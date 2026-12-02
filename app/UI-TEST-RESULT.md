# AgentProof UI — Test Result

Date: 2 Dec 2026 (~01:10 WIB). All tests local/free. No wallet connected, no
signing, no real-chain deployment, nothing paid.

## What was built

- `app/public/index.html` — fully wired Issue / Verify / Browse UI, English
  only, mobile-first (`max-width: 480px`). Import map resolves
  `@taperelay/client` and `viem` from installed `node_modules` (served from
  the app root, not just `public/`). `viem` maps to `src/viem-browser.js`, a
  shim re-exporting only the viem functions the app uses — the full viem
  index re-exports node-only modules (`node:net`, `c-kzg`) and cannot load
  in a browser. The import map also pins every extensionless `@noble/*` /
  `@scure/*` specifier to its real file (`@noble/hashes/sha256` →
  `sha2.js`, `ripemd160` → `legacy.js`, `@noble/curves/abstract/utils` →
  `utils.js`, …) — found one by one from headless-Chrome errors.
- `app/src/app.js` — UI logic. Issue: file → `computeRootHash` →
  `uploadDeliverable` (LIVE only with a pasted `trk1_…` developer key,
  otherwise LOCAL-DEMO via in-memory fake relay, labelled honestly) →
  `issueReceipt` via injected wallet, or — when no contract / no wallet —
  the exact call parameters + instructions, never a fake success.
  Verify: receipt ID → `getReceipt` → `downloadAndVerify` → big
  ✓ MATCH / ✗ MISMATCH + on-chain vs re-hashed root hash. Browse:
  `ReceiptIssued` events via `getLogs`, newest first; "no contract
  deployed yet" while the address is empty. Local demo receipts
  (`demo-N`) are stored in localStorage and verifiable the same way.
- `app/src/config.js` — contract addresses (both empty until deployed),
  chain IDs, explorers, RPC URLs. `getContractAddress()` / explorer helpers.
- `app/src/localDemo.js` — in-memory fake relay (same surface the adapter
  test uses) + `createLocalDemo()`; the real adapter runs against it, so
  local-demo root hashes are byte-identical to live uploads.
- `app/src/viem-browser.js` — browser viem entry point (see above).
- `scripts/sync-config.mjs` (+ `npm run sync-config`) — copies the deployed
  address from `contracts/deployments-testnet.json` (`contract` field) into
  `src/config.js`. Run now: both placeholders stay empty, as expected
  (`testnet: pending_funding`, no mainnet file yet).
- `scripts/demo-e2e.mjs` (+ `app/scripts/demo-e2e.mjs`, `npm run demo-e2e`)
  — headless loop: file → local-demo adapter → deploy to a spawned local
  anvil → `issueReceipt` → `getReceipt`/`verifyReceipt` →
  `downloadAndVerify` → tamper check → `getLogs`.
- `app/src/tapeRelay.js` — two fixes for browser use: `computeRootHash`
  no longer uses Node `Buffer` (pure-JS hex→bytes; Node test still green),
  plus `makeDeveloperKeyAuth()` for the optional live-upload key.
- `app/src/contract.js` — addresses now come from `config.js`
  (re-exported as `ADDRESSES` for compatibility).
- `app/package.json` — `dev` is now `npx serve . -l 5173` (app root, so
  `/src`, `/node_modules`, `/public` are all served). Added `demo-e2e`
  and `sync-config` scripts.
- `app/cdp-check.mjs`, `app/cdp-interact.mjs` — headless-Chrome test
  drivers (CDP over the built-in Node WebSocket, no extra dependency).

## Test results

### 1. `node test-taperelay.mjs` (adapter regression after the Buffer fix)
**16 passed, 0 failed** (incl. live relay1 probes — read-only, unsigned).

### 2. `node scripts/demo-e2e.mjs` (from project root and from `app/`)
**11 passed, 0 failed.**
- Receipt ID: `0`, tx `0x59a58386859ec61ddf5f5f653ea35bcb93342a5d94018b07ac13fc2708eb449e`,
  contract `0x5fbdb2315678afecb367f032d93f642f64180aa3` (anvil-local only).
- `getReceipt` rootHash matches upload; on-chain `verifyReceipt` true;
  `downloadAndVerify` matches=true; tampered file → both verifications
  false; `getLogs` finds 1 `ReceiptIssued` event.
- Note: the first run failed with "insufficient funds" — the anvil key in
  the first draft had a one-digit typo (`…f4f3ff80` vs the real
  `…f4f2ff80`); fixed in the script.

### 3. Serve + headless Chromium (real browser, no console errors)
- `npx serve . -l 5173` from `app/`; page at
  `http://127.0.0.1:5173/public/`; Chrome 1255 headless.
- `?selftest=1` (open via `/public/?selftest=1` — `serve` redirects
  `/public/index.html` to `/public/` and drops the query string):
  **SELFTEST PASS** — rootHash, local-demo upload (3 objects),
  verify matches=true, tamper differs, tampered verify false.
- **Zero console errors, zero failed requests** (only the favicon 404,
  fixed with an inline `data:,` icon).
- Interaction test at 390×844 (phone viewport), driving the real buttons:
  Issue → local-demo receipt `demo-0`, root hash
  `0xa570f1c2c7b742b7a5edff8390e09c366fad03a7ef4ff26d6fb71f3b2fff7ed7`,
  manifest link, "not on-chain" notice with exact `issueReceipt(...)`
  parameters; Verify `demo-0` → **✓ MATCH**, on-chain root hash ==
  re-hashed root hash, 760 bytes via local demo relay. No horizontal
  overflow (`scrollWidth 390 == innerWidth 390`).

## Still waiting (not this task)

- **Contract deployment**: `contracts/deployments-testnet.json` has
  `"contract": null`, status `pending_funding`, deployer testnet balance
  0 OKB. The faucet needs a browser GeeTest captcha — not done here.
  When deployed, run `npm run sync-config` (from `app/`) and the UI
  switches on live contract reads/writes automatically.
- **Live TapeRelay upload**: needs a circuit identity (0.0813 OKB mainnet,
  one-time) + wallet-signed developer key. The UI accepts a pasted
  `trk1_…` key for live upload; without it, local-demo mode is used and
  labelled as such.

## How to re-run

```sh
cd ~/workspace/hackathons/xlayer-tapeout/app
npx serve . -l 5173            # open http://127.0.0.1:5173/public/
node scripts/demo-e2e.mjs      # anvil-local end-to-end (11 checks)
node test-taperelay.mjs        # adapter tests (16 checks)
node cdp-check.mjs "http://127.0.0.1:5173/public/?selftest=1" 12000
node cdp-interact.mjs "http://127.0.0.1:5173/public/"
```
