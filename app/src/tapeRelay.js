/**
 * TapeRelay adapter — the ONLY file that talks to @taperelay/client.
 *
 * Wired 2 Dec 2026 against @taperelay/client 0.1.0-test.132 (installed).
 * API surface read from node_modules/@taperelay/client/README.md + src/*.mjs
 * (plain ES modules — the package ships NO .d.ts; function names/signatures
 * below are copied from the source).
 *
 * VERDICT (see TAPERELAY-TEST-RESULT.md for the full probe log):
 * - READ (download/verify) is FREE and ANONYMOUS: client.getObject /
 *   readFile need no auth; every object is SHA-256-verified on retrieval.
 * - UPLOAD is NOT anonymous: every upload/claim request must carry a signed
 *   auth (sessionAuth from authorizeSession — holder wallet signs ONE
 *   EIP-712 ScopedDelegation, max 24 h, scope 'objects' — or a developer
 *   key `trk1_…` from createDeveloperKey, also wallet-signed, max 366 days).
 *   The account is a TapeOut circuit name (e.g. '1.2.0' -> '1.2.0.tape').
 *   An unauthenticated claim to relay1 is rejected by the server
 *   (400 bad-address). No wallet, no circuit, no upload.
 * - STORAGE COST: relay1 /v1/info (live 2 Dec 2026) reports quota
 *   5,368,709,120 bytes (5 GiB) per circuit and pricing model 'paid' with
 *   summary "5 GiB free per circuit; package: 5 GiB, 90 days, 0.005 BEM".
 *   So uploads inside the 5 GiB/circuit allowance are FREE; beyond that a
 *   5 GiB / 90-day package costs 0.005 BEM (paid in $BEM, not used here).
 * - MINIMAL CIRCUIT COST (if the project owns no circuit yet): the client
 *   ships a one-click starter (starter.mjs: STARTERS[196], official CPU
 *   TAPELIQUID 0x69f663931209096037474d7c20402232e5c762ca). Two X Layer
 *   mainnet txs, read live 2 Dec 2026 via eth_call: TAPEOUT_FEE 0.0013 OKB
 *   + container OPEN fee 0.08 OKB = **0.0813 OKB total** (+ gas). That is a
 *   PAID step needing a wallet with OKB — NOT done here (no-pay rule).
 *   A circuit is per-account identity; the upload itself then costs nothing
 *   within the 5 GiB allowance and no gas.
 * - No KYC seen anywhere in the client or relay1 /v1/info. No TapeCode.
 *
 * Root-hash construction (CORRECTED 2 Dec 2026 — the scaffold's old
 * computeRootHash hashed hex strings; the real construction hashes RAW
 * chunk-hash bytes): fileId = SHA-256 over the concatenation of the 1 MiB
 * chunk SHA-256s (raw 32-byte digests). For >32,766 chunks a second index
 * level applies (Files §3). computeRootHash below replicates files.mjs
 * indexObjectsOf exactly; the test cross-checks it against the client's own
 * planPublicFile().fileId.
 *
 * Share links: the client's shareLink() builds links ONLY for encrypted
 * envelopes (needs a 32-byte fileKey). Public files have no such link, so
 * uploadDeliverable returns a manifest object URL instead:
 *   https://<server>/v1/objects/<manifestSha256>
 * (unsigned GET; anyone can fetch the manifest JSON, then readFile() pulls
 * and verifies every chunk). That URL is what goes in the receipt metadata.
 *
 * Browser note: this file uses a bare '@taperelay/client' import. In Node
 * that resolves from node_modules. In the browser the app needs an import
 * map entry for '@taperelay/client' (Day-2 UI work) — the scaffold's
 * public/index.html has none yet.
 */

import {
  createClient,
  uploadFile,
  readFile,
  planPublicFile,
  parseManifest,
  developerKeyAuth,
  CHUNK,
  FANOUT,
} from '@taperelay/client';

/** Default TapeRelay node (team node relay1; the demo site connects here). */
export const DEFAULT_SERVER = 'relay1.taperelay.com:4246';
export const DEFAULT_SERVER_URL = `https://relay1.taperelay.com:4246`;

/** SHA-256 hex of bytes (async — Web Crypto). */
export async function sha256Hex(bytes) {
  const digest = await globalThis.crypto.subtle.digest('SHA-256', bytes);
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

/**
 * Compute the TapeRelay root hash (== fileId) of a file.
 * Construction (Files §3, files.mjs indexObjectsOf): split into 1 MiB
 * chunks, SHA-256 each chunk, concatenate the RAW 32-byte digests into
 * index object(s); fileId = SHA-256 of the top-level index object.
 * Single chunk: fileId is just that chunk's hash. Empty input: SHA-256 of
 * nothing (the client itself rejects 0-byte files — layout() requires
 * size >= 1 — so this is only a local edge case).
 * Returns lowercase hex WITHOUT 0x prefix (the client's native form);
 * use toBytes32() for the on-chain 0x-prefixed form.
 */
export async function computeRootHash(fileBytes) {
  const chunkHashes = [];
  for (let off = 0; off < fileBytes.length; off += CHUNK) {
    chunkHashes.push(await sha256Hex(fileBytes.subarray(off, off + CHUNK)));
  }
  if (chunkHashes.length === 0) return sha256Hex(new Uint8Array(0));
  // Pure-JS hex -> bytes (no Node Buffer: this file also runs in the browser).
  const hexToBytes = (h) => {
    const out = new Uint8Array(h.length / 2);
    for (let i = 0; i < out.length; i++) out[i] = parseInt(h.slice(i * 2, i * 2 + 2), 16);
    return out;
  };
  const concat = (...parts) => {
    const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
    let o = 0;
    for (const p of parts) { out.set(p, o); o += p.length; }
    return out;
  };
  if (chunkHashes.length <= FANOUT) {
    return sha256Hex(concat(...chunkHashes.map(hexToBytes)));
  }
  // Two-level index (Files §3): lower index objects of ≤FANOUT hashes each.
  const lowerHashes = [];
  for (let j = 0; j < chunkHashes.length; j += FANOUT) {
    lowerHashes.push(await sha256Hex(concat(...chunkHashes.slice(j, j + FANOUT).map(hexToBytes))));
  }
  return sha256Hex(concat(...lowerHashes.map(hexToBytes)));
}

/** 0x-prefixed bytes32 form of a bare 64-hex root hash. */
export function toBytes32(hex64) {
  const h = String(hex64).toLowerCase().replace(/^0x/, '');
  if (!/^[0-9a-f]{64}$/.test(h)) throw new Error(`not a 32-byte hash: ${hex64}`);
  return `0x${h}`;
}

/** Accept a 0x-prefixed or bare root hash; return bare lowercase hex. */
export function normalizeRootHash(h) {
  return toBytes32(h).slice(2);
}

/**
 * Build an authenticated TapeRelay client.
 * @param {object} [opts] - { fetch?, mirrors? } passed to createClient().
 * The client itself holds no identity — identity lives in `auth` (see below).
 */
export function makeClient(opts) {
  return createClient(opts ?? {});
}

/**
 * Upload a deliverable to TapeRelay.
 *
 * REQUIRED (no anonymous upload exists): an `auth` object — either
 *   sessionAuth(session) where session = await authorizeSession({
 *     wallet,            // eip1193Wallet(provider, holderAddress) — the
 *                        // holder's wallet signs ONE EIP-712 ScopedDelegation
 *     account,           // circuit name, e.g. '1.2.0'
 *     servers,           // server names from the circuit's discovery file,
 *                        // e.g. ['relay1.taperelay.com:4246']
 *     now: client.now(), scopes: ['objects'] })
 *   or developerKeyAuth(key) from createDeveloperKey(...) (wallet-signed,
 *   up to 366 days, `trk1_…`, shown once, revocable).
 * Without auth this throws BEFORE any network call — uploading without an
 * identity is not a thing the protocol offers.
 *
 * @param {Uint8Array} fileBytes - the file to store (>= 1 byte)
 * @param {object} opts - { fileName, auth, circuitId?, servers?, client?,
 *   nodeUrl?, contentType? }
 * @returns {Promise<{ shareLink, rootHash, fileId, manifestSha256,
 *   manifest, manifestJson, uploaded, claimed, server }>}
 *   rootHash: 0x-prefixed bytes32 for the on-chain receipt.
 *   fileId: bare-hex top index hash (== rootHash without 0x).
 *   shareLink: manifest object URL (see header note — public files have
 *   no encrypted-envelope shareLink in this client version).
 */
export async function uploadDeliverable(fileBytes, opts = {}) {
  const { fileName = 'deliverable.bin', auth, servers, client, contentType } = opts;
  if (!auth) {
    throw new Error(
      'tapeRelay.uploadDeliverable needs an authenticated identity: pass ' +
        "auth = sessionAuth(await authorizeSession({ wallet, account: '<circuit>', " +
        "servers, now: client.now(), scopes: ['objects'] })) — the holder wallet " +
        'signs one EIP-712 ScopedDelegation (max 24 h). Anonymous upload is not ' +
        'supported by TapeRelay; the relay rejects unsigned claims. ' +
        'A minimal circuit costs 0.0813 OKB on X Layer mainnet (starter, read ' +
        'live 2 Dec 2026) — a paid step, not taken here.'
    );
  }
  if (!fileBytes || fileBytes.length < 1) throw new Error('fileBytes must be >= 1 byte (TapeRelay files are >= 1 byte)');
  const cl = client ?? createClient();
  const serverList = servers?.length ? [...servers] : [opts.nodeUrl ? serverNameOf(opts.nodeUrl) : DEFAULT_SERVER];
  const server = serverList[0];
  // withManifest:true also uploads the manifest JSON as an object, so anyone
  // holding the manifest hash can fetch + verify the file without auth.
  const plan = await planPublicFile(fileBytes, {
    name: fileName,
    contentType: contentType ?? 'application/octet-stream',
    wholeSha256: true,
    withManifest: true,
  });
  const res = await uploadFile(cl, server, auth, fileBytes, { plan });
  // uploadFile's return does not echo the manifest object — take it from
  // the plan (withManifest:true put it in plan.manifestObject).
  const manifestSha256 = plan.manifestObject?.sha256 ?? null;
  const rootHash = toBytes32(res.fileId);
  const shareLink = manifestSha256
    ? `https://${server}/v1/objects/${manifestSha256}`
    : `https://${server}/v1/objects/${res.fileId}`;
  return {
    shareLink,
    rootHash,
    fileId: res.fileId,
    manifestSha256,
    manifest: res.manifest,
    manifestJson: res.manifestJson,
    uploaded: res.uploaded,
    claimed: res.claimed,
    server,
  };
}

/** 'https://relay1.taperelay.com:4246' or 'relay1.taperelay.com:4246' -> server name. */
export function serverNameOf(urlOrName) {
  const s = String(urlOrName).replace(/^https?:\/\//, '').replace(/\/$/, '');
  if (!/^[a-z0-9.-]+:[1-9][0-9]{0,4}$/.test(s)) throw new Error(`bad server name: ${urlOrName}`);
  return s;
}

/**
 * Parse an uploadDeliverable shareLink (manifest object URL) into
 * { server, manifestSha256 }. Also accepts a bare 64-hex manifest hash
 * (server defaults to relay1) or a bare fileId (NOT resolvable on its own —
 * the manifest hash is required; throws).
 */
export function parseShareLinkArg(shareLink) {
  const s = String(shareLink ?? '').trim();
  const m = /^https?:\/\/([a-z0-9.-]+(?::[1-9][0-9]{0,4})?)\/v1\/objects\/([0-9a-f]{64})$/i.exec(s);
  if (m) {
    const host = m[1].includes(':') ? m[1] : `${m[1]}:443`;
    return { server: host, manifestSha256: m[2].toLowerCase() };
  }
  if (/^[0-9a-f]{64}$/i.test(s)) return { server: DEFAULT_SERVER, manifestSha256: s.toLowerCase() };
  throw new Error(
    `cannot parse shareLink (want the manifest object URL returned by uploadDeliverable, or a bare manifest sha256): ${shareLink}`
  );
}

/**
 * Build an auth object from a TapeRelay developer key (`trk1_…`).
 * A developer key is created once by the circuit holder's wallet
 * (createDeveloperKey, wallet-signed, up to 366 days, revocable) and is
 * the only auth the browser UI can accept without an EIP-712 session
 * signing flow. Returns null for an empty key. Never log the key.
 */
export function makeDeveloperKeyAuth(key) {
  const k = String(key ?? '').trim();
  if (!k) return null;
  return developerKeyAuth(k);
}

/**
 * Download a deliverable from TapeRelay and verify it chunk by chunk.
 * FREE + ANONYMOUS: reads are unsigned; client.getObject verifies every
 * object's SHA-256, readFile() additionally verifies index/chunk lengths
 * and the whole-file SHA-256 from the manifest. This function then re-hashes
 * the downloaded bytes with computeRootHash and compares against the
 * expected root hash from the on-chain receipt.
 * @param {string} shareLink - manifest object URL from uploadDeliverable
 *   (or bare manifest sha256; server then defaults to relay1)
 * @param {string} expectedRootHash - 0x-prefixed bytes32 from the receipt
 *   (or bare hex)
 * @param {object} [opts] - { client?, servers? }
 * @returns {Promise<{ bytes: Uint8Array, matches: boolean,
 *   actualRootHash: string, manifest: object }>}
 */
export async function downloadAndVerify(shareLink, expectedRootHash, opts = {}) {
  const { server, manifestSha256 } = parseShareLinkArg(shareLink);
  const cl = opts.client ?? createClient();
  const servers = opts.servers?.length ? [...opts.servers] : [server];
  // 1. Fetch + parse the manifest (unsigned GET; hash-verified by getObject).
  const manifestBytes = await cl.getObject(server, manifestSha256, { maxBytes: 16384 });
  const manifest = parseManifest(new TextDecoder().decode(manifestBytes));
  // 2. Fetch every chunk via readFile — verifies index/chunk hashes +
  //    lengths + whole-file sha256 (Files §3.6) internally.
  const bytes = await readFile(cl, servers, manifest);
  // 3. Independent re-hash + compare against the on-chain receipt value.
  const actualRootHash = toBytes32(await computeRootHash(bytes));
  const expected = toBytes32(expectedRootHash);
  return { bytes, matches: actualRootHash === expected, actualRootHash, manifest };
}
