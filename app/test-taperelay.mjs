// AgentProof TapeRelay test — Day 1, risk #1.
// Runs WITHOUT chain, WITHOUT wallet, WITHOUT signing, WITHOUT payment:
//  - local: computeRootHash cross-checked against the client's own
//    planPublicFile().fileId; full upload -> download -> verify loop against
//    an in-memory fake relay implementing the same client surface
//    (claim/upload/getObject) the real client uses.
//  - live (unsigned, free): relay1 /v1/info + unsigned read probes.
//  - gated: upload without auth throws in the adapter before any network;
//    an unsigned claim sent directly to relay1 is rejected server-side.
// Run: node test-taperelay.mjs   (from app/)
import { createClient, planPublicFile, pricingView, sha256Hex } from '@taperelay/client';
import {
  computeRootHash,
  toBytes32,
  uploadDeliverable,
  downloadAndVerify,
  DEFAULT_SERVER,
} from './src/tapeRelay.js';

let pass = 0;
let fail = 0;
const ok = (name, cond, extra = '') => {
  console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${extra ? ' — ' + extra : ''}`);
  cond ? pass++ : fail++;
};
const eq = (a, b) => Buffer.from(a).equals(Buffer.from(b));

// ---------- Fake relay: same surface uploadFile/readFile use ----------
class FakeRelay {
  constructor() { this.store = new Map(); }
  async claim(_name, _auth, objects) {
    const missing = objects.filter((s) => !this.store.has(s));
    return { claimed: objects.filter((s) => this.store.has(s)), missing };
  }
  async upload(_name, _auth, bytes) {
    const sha = sha256Hex(bytes);
    const created = !this.store.has(sha);
    this.store.set(sha, bytes);
    return { created, sha256: sha };
  }
  async getObject(_name, sha, { maxBytes } = {}) {
    const b = this.store.get(sha);
    if (!b) { const e = new Error('not-found'); e.code = 'not-found'; e.status = 404; throw e; }
    if (maxBytes && b.length > maxBytes) { const e = new Error('too-large'); e.code = 'too-large'; throw e; }
    if (sha256Hex(b) !== sha) { const e = new Error('hash-mismatch'); e.code = 'hash-mismatch'; throw e; }
    return b;
  }
  async has(_name, sha) { return this.store.has(sha); }
}
const fakeAuth = { account: '1.2.0.tape' }; // stand-in: real auth is sessionAuth()/developerKeyAuth()

// ---------- 1. computeRootHash == client's own fileId ----------
for (const [label, size] of [['tiny', 53], ['exactly-1MiB', 1024 * 1024], ['2.5MiB-3-chunks', 2 * 1024 * 1024 + 512 * 1024]]) {
  const bytes = new Uint8Array(size);
  for (let i = 0; i < size; i++) bytes[i] = (i * 7 + 13) & 0xff; // deterministic
  const plan = await planPublicFile(bytes, { name: 'test.bin', wholeSha256: true });
  const ours = await computeRootHash(bytes);
  ok(`rootHash matches client fileId (${label}, ${size} bytes)`, ours === plan.fileId, `fileId=${plan.fileId.slice(0, 16)}…`);
}

// ---------- 2. Local end-to-end: upload -> shareLink+rootHash -> verify ----------
const fake = new FakeRelay();
const deliverable = new TextEncoder().encode(
  'AgentProof deliverable — audit report #001\n' +
  'Agent: circuit 1.2.0 | Client: acme | Job: job-001\n' +
  'Finding: none. All checks passed.\n'.repeat(40)
);
const up = await uploadDeliverable(deliverable, {
  fileName: 'audit-001.txt',
  auth: fakeAuth,
  client: fake,
  servers: [DEFAULT_SERVER],
});
ok('upload returns fileId + rootHash', up.fileId?.length === 64 && up.rootHash === toBytes32(up.fileId), `rootHash=${up.rootHash}`);
ok('upload returns manifest shareLink', up.shareLink === `https://relay1.taperelay.com:4246/v1/objects/${up.manifestSha256}`, up.shareLink);
ok('upload uploaded chunk+index+manifest objects', up.uploaded >= 3, `uploaded=${up.uploaded} claimed=${up.claimed}`);

const ver = await downloadAndVerify(up.shareLink, up.rootHash, { client: fake });
ok('downloadAndVerify matches=true, bytes identical', ver.matches === true && eq(ver.bytes, deliverable), `actualRootHash=${ver.actualRootHash}`);

// ---------- 3. Tamper: 1 byte changed -> matches false ----------
const tampered = Uint8Array.from(deliverable);
tampered[10] ^= 0x01;
const tamperedHash = toBytes32(await computeRootHash(tampered));
ok('1-byte change -> different rootHash', tamperedHash !== up.rootHash, tamperedHash);
const verTampered = await downloadAndVerify(up.shareLink, tamperedHash, { client: fake });
ok('downloadAndVerify vs tampered rootHash -> matches=false', verTampered.matches === false && eq(verTampered.bytes, deliverable), `actual=${verTampered.actualRootHash}`);

// Stored-chunk corruption must be caught by the client's own hash check:
const chunkSha = [...fake.store.keys()].find((k) => k !== up.fileId && k !== up.manifestSha256);
fake.store.set(chunkSha, Uint8Array.from(fake.store.get(chunkSha)).map((b, i) => (i === 0 ? b ^ 0xff : b)));
let threw = null;
try { await downloadAndVerify(up.shareLink, up.rootHash, { client: fake }); } catch (e) { threw = e; }
ok('corrupted stored chunk -> download throws hash-mismatch', threw?.code === 'hash-mismatch' || /hash-mismatch/i.test(String(threw?.message)), `threw=${threw?.code ?? threw?.message}`);

// ---------- 4. No-auth upload is refused by the ADAPTER (before network) ----------
let noAuthErr = null;
try { await uploadDeliverable(deliverable, { fileName: 'x.txt', client: fake }); } catch (e) { noAuthErr = e; }
ok('uploadDeliverable without auth throws (no network call)', /authorizeSession|Anonymous upload is not/.test(noAuthErr?.message ?? ''), (noAuthErr?.message ?? '').slice(0, 90));

// ---------- 5. Live probes: unsigned + free (relay1) ----------
const live = createClient();
try {
  const info = await live.info(DEFAULT_SERVER);
  ok('live relay1 /v1/info reachable (unsigned)', info?.protocol === 'taperelay', `servers=${info.servers?.join(',')}`);
  const pv = pricingView(info.pricing);
  ok('live relay1 quota is 5 GiB/circuit', info.quota?.storageBytes === 5368709120, `quota=${info.quota?.storageBytes}`);
  console.log(`      live pricing: model=${info.pricing?.model} summary=${pv.summary ?? info.pricing?.summary}`);
} catch (e) {
  ok('live relay1 /v1/info reachable (unsigned)', false, `${e.code} ${e.message}`);
}
try {
  const hasIt = await live.has(DEFAULT_SERVER, '00'.repeat(32));
  ok('live unsigned HEAD/has works (nonexistent object -> false)', hasIt === false);
} catch (e) {
  ok('live unsigned HEAD/has works (nonexistent object -> false)', false, `${e.code} ${e.message}`);
}
try {
  await live.getObject(DEFAULT_SERVER, '11'.repeat(32));
  ok('live unsigned getObject of missing object -> not-found', false, 'unexpectedly returned bytes');
} catch (e) {
  ok('live unsigned getObject of missing object -> not-found', e.code === 'not-found' || e.status === 404, `${e.code} status=${e.status}`);
}
// Server-side auth gate, via the real upload entry point's first step (claim):
try {
  await live.claim(DEFAULT_SERVER, undefined, ['22'.repeat(32)]);
  ok('live unsigned claim is rejected server-side', false, 'unexpectedly accepted');
} catch (e) {
  ok('live unsigned claim is rejected server-side', e.code === 'bad-address' || e.status === 400 || e.status === 401, `${e.code} status=${e.status}`);
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
