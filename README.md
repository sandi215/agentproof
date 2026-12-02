# AgentProof — Verifiable Work Receipts for AI Agents

**Hackathon:** X Layer TapeOut Accelerate (OKX) — $100,000 USDT pool
(1st $20k x1, 2nd $10k x5, 3rd $6k x5). Solo, online.
**Deadline (provisional):** 8 Dec 2026 06:59 WIB. Submit via Google Form
https://forms.gle/EoDNbxQ65dev1wFd9. Demo video recommended, max 3 min.
**Status:** DAY 1 DONE 2 Dec 2026 (build dimulai 2 Des, bukan 4 Des — per riset §8.4). Kontrak: forge test 6/6. Adapter TapeRelay: 16/16 test. UI: wired + selftest PASS + demo-e2e anvil 11/11. Kontrak testnet BELUM deploy — pending faucet (browser task, captcha GeeTest). TapeRelay live upload BUTUH circuit (0,0813 OKB mainnet) + wallet sign — TIDAK pivot ke Agent Guard (lihat laporan Day 1 ke parent: gate OKB sama untuk kedua konsep). Video + submit: 6–7 Des.

## The idea (one paragraph)

Anyone hiring an AI agent today has the same problem: the agent says "done", but
there is no tamper-proof proof of WHAT was delivered, WHEN, and BY WHOM.
AgentProof fixes that. An agent uploads its deliverable (report, code, audit,
forecast) to **TapeRelay** — chunked, SHA-256-verified, client-verified storage
on X Layer — and an **X Layer smart contract** records a receipt:
`{rootHash, agentCircuitId, client, jobId, timestamp}`. Anyone can verify a
receipt in seconds: re-fetch the file from TapeRelay, re-hash the chunks, compare
against the on-chain receipt. The agent's identity is its **TapeOut circuit**
(e.g. `1.2.0`), so the receipt is bound to a real on-chain identity, not a
username. If the file changes by one byte, verification fails. That is the whole
product: **proof of agent work you can check, not trust.**

## Why this concept (ranked #1 of 3)

| Concept | Fit | Build in ~3 days? | TapeOut integration | Verdict |
|---|---|---|---|---|
| **1. AgentProof — verifiable agent work receipts** | Sandi's exact lane (he operates an AI agent); trust is the missing piece of the agent economy | Yes: 1 contract + TapeRelay client + web UI | TapeRelay (X Layer native) + circuit identity + X Layer contract | **RECOMMENDED** |
| 2. AgentEscrow — milestone escrow for agent jobs | Strong commercial story (lock pay -> deliver -> release) | Tight: escrow + dispute + token handling | Same as #1, plus payments | Runner-up; more scope, needs a payment token on X Layer |
| 3. ProofCast — verifiable AI-agent forecasts | Fits Sandi's forecasting lane (make.fun); resolution via free TapeAPI price feed | Yes, but oracle/resolution adds scope | Weaker: TapeAPI lives on BNB Chain, only the receipt is on X Layer | Third; weaker X Layer story |

AgentProof wins because it is the smallest build with the strongest TapeOut story,
it is literally the problem Sandi lives every day (an agent delivering work to a
client), and every judging criterion maps to it: User Value (clients hiring agents
need proof), Innovation (receipts bound to circuit identity), Ecosystem
Integration (TapeRelay + X Layer contracts + circuit identity), Product Readiness
(a working upload -> receipt -> verify loop in one sitting), demo video (a 3-minute
screen recording with subtitles tells the whole story, no speaking needed).

## Architecture

```
User / Agent (browser)
  │ 1. upload deliverable file
  ▼
TapeRelay client (@taperelay/client, X Layer mainnet, test phase)
  │ chunks file into 1 MiB SHA-256 chunks, returns root hash + share link
  │ 5 GiB free per circuit per node; no gas
  ▼
AgentProofReceipts.sol (X Layer)
  │ issueReceipt(rootHash, agentCircuitId, client, jobId, metadataURI)
  │ emits ReceiptIssued(receiptId, rootHash, agent, client, timestamp)
  ▼
Anyone: verifyReceipt(receiptId) -> re-fetch from TapeRelay -> re-hash -> match
```

- **contracts/** — Foundry project. `AgentProofReceipts.sol`: receipt registry
  (issue, verify-view, list by agent/client). No payments in v1 (keeps the audit
  surface tiny; a fee can be added later as `issueReceipt` payable).
- **app/** — static web app (no framework lock-in; vanilla JS + viem). Pages:
  Issue (upload -> TapeRelay -> mint receipt), Verify (paste receipt ID or file ->
  re-hash -> match/mismatch), Browse (recent receipts from contract events).
- **TapeRelay adapter** — `app/src/tapeRelay.js` isolates the client library so
  the exact `@taperelay/client` method names (unread — npm page 403, see
  RESEARCH.md §2) can be slotted in during build without touching anything else.
  The on-chain story does NOT depend on TapeRelay API details: the root hash is
  computed locally (SHA-256) and stored on-chain either way.

## Tech stack

- Chain: X Layer (mainnet 196 for submit; testnet **1952** for dev — verified live;
  official docs saying 195 are stale). RPC: https://rpc.xlayer.tech (mainnet),
  https://testrpc.xlayer.tech (testnet). Faucet: official, 0.2 OKB/day.
- Contracts: Solidity ^0.8.24, Foundry (forge 1.9.0 in this VM). No external
  dependencies in v1 (no OpenZeppelin import — keeps `forge build` offline-safe).
- Frontend: vanilla JS + viem (browser bundle), `@taperelay/client` via npm.
  No build framework required; `npx serve` is enough for the demo.
- Demo video: screen recording + subtitles/AI voice (Sandi does not speak on
  camera). Script outline in `docs/demo-script.md` (to be written during build).

## Build plan (3 days, when the slot frees ~4 Dec)

- **Day 1 — chain + storage.** Deploy `AgentProofReceipts` to X Layer testnet
  (faucet 0.2 OKB/day). Resolve open risk #2 first: test `@taperelay/client`
  upload (ephemeral identity vs circuit needed) + confirm exact API from the
  installed package README. Wire `tapeRelay.js` adapter. Local end-to-end:
  upload -> hash -> receipt -> verify.
- **Day 2 — app + polish.** Finish Issue/Verify/Browse UI (mobile-friendly —
  Sandi is phone-only; the demo is recorded from a phone-sized viewport).
  Foundry tests green. Deploy to X Layer mainnet IF a tiny amount of OKB is
  sourced (see risk #1); otherwise submit with testnet contracts + a note.
  Record the demo (screen capture + subtitles).
- **Day 3 — submit.** README + repo public on GitHub (sandi215), demo video
  (<3 min, subtitles), submit via the Google Form with: repo link, contract
  addresses (testnet + mainnet if deployed), TapeRelay share links, video link,
  project description (target users + revenue model: freemium — first receipts
  free, then a tiny per-receipt fee in OKB).

## Submission checklist

- [ ] Contract deployed (testnet 1952; mainnet 196 if OKB sourced)
- [ ] TapeRelay integration live (real upload -> real receipt -> real verify)
- [ ] Public GitHub repo (MIT) with README + demo instructions
- [ ] Demo video <= 3 min, subtitles, no speaking required
- [ ] Google Form submitted before 8 Dec 2026 06:59 WIB (provisional — watch
      for a moved deadline)
- [ ] Project description covers: target users, problem, revenue model

## Open risks (see RESEARCH.md §7)

1. Mainnet OKB gas for deployment (no OKB held; testnet faucet is free).
2. TapeRelay upload identity (circuit needed? cost?).
3. `@taperelay/client` exact API (npm page 403 — read from installed package).
4. Deadline is provisional.
5. TapeCode is paid — not used.

## What Sandi must do

Nothing yet. During the build he may be asked for: (a) a tiny amount of mainnet
OKB for deployment gas ONLY if no free source is found — do NOT buy without his
explicit go; (b) a 3-minute screen recording slot for the demo (or the agent
records it and he approves). No account, key, KYC, or payment is needed for prep.
