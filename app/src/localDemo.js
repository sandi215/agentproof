/**
 * Local-demo TapeRelay — in-memory fake relay for LOCAL-DEMO mode.
 *
 * Same fake-relay surface the adapter test (test-taperelay.mjs) uses:
 * claim / upload / getObject / has, with SHA-256 verification on read.
 * Nothing here touches the network. The store lives in memory (one
 * browser session) plus a manifest->bytes index kept only in memory —
 * local-demo files are NOT persisted and NOT on any real relay.
 *
 * A local-demo upload goes through the REAL adapter (uploadDeliverable +
 * planPublicFile + computeRootHash), only the relay client is fake, so
 * the rootHash produced here is byte-identical to a live upload of the
 * same file.
 */
import { sha256Hex } from '@taperelay/client';
import {
  computeRootHash,
  toBytes32,
  uploadDeliverable,
  downloadAndVerify,
  DEFAULT_SERVER,
} from './tapeRelay.js';

/** In-memory object store implementing the client relay surface. */
export class FakeRelay {
  constructor() {
    this.store = new Map();
  }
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
    if (!b) {
      const e = new Error('not-found');
      e.code = 'not-found';
      e.status = 404;
      throw e;
    }
    if (maxBytes && b.length > maxBytes) {
      const e = new Error('too-large');
      e.code = 'too-large';
      throw e;
    }
    if (sha256Hex(b) !== sha) {
      const e = new Error('hash-mismatch');
      e.code = 'hash-mismatch';
      throw e;
    }
    return b;
  }
  async has(_name, sha) {
    return this.store.has(sha);
  }
}

/** Stand-in auth — the fake relay ignores it; the real adapter requires one. */
export const FAKE_AUTH = { account: '1.2.0.tape' };

/**
 * One local-demo session: a fake relay + the manifest hashes it holds.
 * Create one per page load (module-level singleton in app.js).
 */
export function createLocalDemo() {
  const relay = new FakeRelay();
  const manifests = new Set();
  return {
    relay,
    /** Upload via the real adapter against the fake relay. */
    async upload(fileBytes, fileName) {
      const up = await uploadDeliverable(fileBytes, {
        fileName,
        auth: FAKE_AUTH,
        client: relay,
        servers: [DEFAULT_SERVER],
      });
      if (up.manifestSha256) manifests.add(up.manifestSha256);
      return { ...up, mode: 'local-demo' };
    },
    /** Verify via the real adapter against the fake relay. */
    async verify(shareLink, expectedRootHash) {
      return downloadAndVerify(shareLink, expectedRootHash, { client: relay });
    },
    /** True if this manifest hash was uploaded in this session. */
    hasManifest(manifestSha256) {
      return manifests.has(String(manifestSha256).toLowerCase());
    },
  };
}

/** Re-exported for the demo script / tests: root hash of bytes. */
export { computeRootHash, toBytes32 };
