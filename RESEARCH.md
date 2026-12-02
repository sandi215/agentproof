# X Layer TapeOut Accelerate — Research Notes

Prep done 23 Nov 2026 (scaffold phase). Sources are public web pages + live RPC checks.
Deadline (provisional): **8 Dec 2026 06:59 WIB** (= 7 Dec 23:59 UTC). Submit via
Google Form https://forms.gle/EoDNbxQ65dev1wFd9. Pool 100,000 USDT
(1st $20k x1, 2nd $10k x5, 3rd $6k x5). Solo allowed, online. Prizes paid IN STAGES
(schedule/milestones agreed per team) — not lump-sum. Demo video recommended, max 3 min.
Shortlist attends offline Demo Day (location/date unknown).
Official page: https://web3.okx.com/xlayer/build-x-series

## 1. What TapeOut is

On-chain hardware-manufacturing protocol: NAND gates (logic) + LATCH (state) ->
circuits -> processors/machines. Launched 15 Aug 2026 by Blonskr. A "tape-out" mints
a Circuit NFT on a processor contract. Proof of Design (PoD): submit circuits to
solve defined tasks; verified circuits become mining machines earning $BEM
(21M supply, on BNB Chain). Core deployments live on BNB Chain (chainId 56);
X Layer expansion is via TapeRelay (live test on X Layer mainnet).

Guides:
- TapeOut Complete Beginner's Guide v1.5 (Sep 2026, 144 pp, EN machine translation):
  https://tapeoutdaily.ai/downloads/tapeout-complete-beginners-guide-v1.5-en.pdf
- Ecosystem reference (independent): https://tape4fun.com/en/index.html
- TapeOut Market (FAQ incl. tape-out costs): https://tapeout.market/

## 2. TapeRelay — the key primitive (X Layer, LIVE in test mode)

Federated, client-verified file storage + encrypted messaging, live on X Layer
mainnet since ~10 Nov 2026 (3 contracts deployed 11/10; 5 team nodes relay1–relay5).
- Files split into 1 MiB chunks, named by SHA-256; browser verifies every chunk on
  retrieval — any altered byte is detected. Theoretical max file ~1 PiB.
- No gas for uploads/downloads/messages. Blockchain handles identity, node list,
  economics only. Everything encrypted; nodes see ciphertext only.
- Identity = TapeOut circuit (ERC-721), e.g. `1.2.0`. A circuit transfer invalidates
  the old owner's signature. An app + its circuit can be sold as one asset.
- Test-period allowance: **5 GiB free storage per circuit per node**
  (5,368,709,120 bytes). Storage beyond free allowance paid in $BEM.
- Default upload stores PUBLIC files (anyone with the hash can read); private
  content uses encrypted files.
- Demo site connects to relay1 only; identity is bound to a node (switching nodes
  = new identity). Cross-node messaging protocol supported. Third-party nodes NOT
  open yet (all 5 nodes team-operated; node software MIT).
- npm clients (published 11/17): `@taperelay/client`, `@tapestore/client`.
- The official whitepaper is itself stored on TapeRelay (share link works in plain
  Chrome, no wallet: "Encrypted, chunk-by-chunk verification passed").
- Sources: KuCoin analysis https://www.kucoin.com/news/insight/X/6afd698a9278e40007d87d41
  (verified against official site, docs, npm libs, on-chain contracts);
  @TapeOutWorld announcement via https://twiscan.com/en/x/TapeOutWorld/2111758972315390245

OPEN (build phase step 1): exact `@taperelay/client` API (npm page returned 403 to
the text fetcher — read the README from the installed package during build) and
whether uploading requires an owned circuit (and what a minimal circuit costs on
X Layer). The scaffold's `app/src/tapeRelay.js` wraps the client behind a
documented adapter interface so the exact method names can be slotted in.

## 3. TapeAPI — free public service (BNB Chain, NOT X Layer)

- Free public service: https://api.tapeapi.fun — signed, block-pinned reads of BNB
  Chain + TapeOut, no sign-up, no key, 600 free calls/min/IP. Methods include
  `blockNumber`, `balance`, `tokenInfo`, `tokenBalance`, `nftOwner`, `pairPrice`,
  `bnbUsd`, `tapeName`. Public relay at https://relay.tapeapi.fun (free private
  channels). MCP at https://api.tapeapi.fun/mcp.
- SDK `@tapeapi/sdk` (Node 20+, browsers, DeWEB, Cloudflare Workers). NOT on npm:
  clone https://github.com/BruceLanLan/tapeapi or install the release tgz.
  Docs: https://tapeapi.fun/docs/en/public-api and
  https://github.com/brucelanlan/tapeapi/blob/HEAD/docs/guides/introduction.md
- Identity: a service is a TapeOut circuit container (ERC-6551 account); manifest
  `.well-known/tapeapi.json`; EIP-712 delegation; every answer signed + verified.
- Public service identity `11.1013.tape`, container
  `0x1b2A657BcBa9D3229f57aC2f4FcbEE2AA756aAe8`, processor 1013
  (`0xe02c26c7432A7121168AA9B610DE24eCf9a1a414`). Latest release 3.0.0 (2026-11-06).
- USE IN THIS PROJECT: auxiliary only (e.g. price resolution for a forecast
  concept). It is on BNB Chain, so it does NOT satisfy the "on X Layer"
  requirement by itself. Do not build the core on it.

## 4. TapeCode — AI dev tool (PAID — do NOT use)

- Natural language -> app -> auto code review -> circuit container -> one-click
  deploy of smart contracts + on-chain websites. Passed a Salus penetration test
  (~12 Oct). Traditional domain binding supported.
- Compute credits are PAID (top-up; +50% bonus through end of 2026, bonus cost
  covered by Blonskr personally). No free tier found in any source.
- Verdict: BLOCKED by the no-pay rule. Build with standard tooling instead
  (Foundry + viem + static frontend), which the team already knows.

## 5. DeWEB — on-chain websites (stretch goal, not day-1)

- Sites live in circuit containers; visit as `{id}-{cpu}.tapekit.org`
  (e.g. https://4339-0.tapekit.org/). Upload via HashPort or tapeout.space.
- TapeKit = open-source DeWEB browser kernel (reads on-chain sites from multiple
  nodes, verifies every byte).
- Tape-out costs are REAL money: components (NAND/LATCH) + protocol tape-out fee
  + network gas. Three separate costs — check actual amounts before confirming.
  (Source: https://tapeout.market/ FAQ.)
- Verdict: frontend ships as a normal static site first; attempt a DeWEB tape-out
  only if a free/cheap path is found during the build.

## 6. X Layer network — VERIFIED LIVE (23 Nov 2026, direct RPC checks)

X Layer migrated from Polygon CDK zkEVM to the OP Stack in Oct 2025
(re-genesis block 42,810,021). It is a standard EVM chain: Foundry, Hardhat,
ethers.js, viem, web3.py all work unchanged.

| Network | Chain ID | RPC | Explorer |
|---|---|---|---|
| Mainnet | 196 (0xc4) | https://rpc.xlayer.tech | https://www.okx.com/web3/explorer/xlayer |
| Testnet | **1952** (0x7a0) | https://testrpc.xlayer.tech | https://www.okx.com/web3/explorer/xlayer-test |

- Mainnet RPC verified live: `eth_chainId` -> `0xc4`, block `0x49177b5`.
- Testnet RPC verified live: `eth_chainId` -> `0x7a0` (= 1952). WARNING: the
  official docs page (xlayer-docs GitHub, crawled 31 days ago) still says testnet
  is 195 — that is STALE (pre-re-genesis). Use **1952**.
- Alt testnet RPC https://xlayertestrpc.okx.com did NOT respond — do not use it.
- Testnet faucet (official, OKX docs): max **0.2 OKB/day**.
  Guide: https://web3.okx.com/onchainos/dev-docs/xlayer/developer/bridge/get-testnet-okb-from-faucet
  (thirdweb lists 0.01 OKB/day from its own faucet — use the official one).
- Gas token: OKB on both networks. Testnet OKB is free from the faucet.
- Docs: https://github.com/okx/xlayer-docs (network info, RPC endpoints, faucet guide).

## 7. Open risks (must be resolved during the build)

1. **Mainnet OKB gas for deployment.** Nobody holds OKB (agent wallet: Sepolia/
   Base Sepolia ETH only; Sandi: BNB dust, no OKB). X Layer mainnet deploy gas is
   low (OP Stack L2, likely ~$0.01–0.05) but still needs real OKB. Plan: build +
   test on testnet 1952 (free faucet); submit with testnet contracts + a clear
   note; in parallel try to source a tiny amount of mainnet OKB via the official
   Telegram support channel (https://t.me/+-7ouB60aYig2MmM1) — no payment from
   Sandi. Do NOT buy OKB without his explicit go.
2. **TapeRelay upload identity.** Unverified whether uploading needs an owned
   circuit (which costs components + fee + gas). Build step 1: test
   `@taperelay/client` upload with an ephemeral identity; if a circuit is
   required, price a minimal circuit on X Layer testnet/mainnet first.
3. **`@taperelay/client` exact API.** npm page 403 to the text fetcher. Read the
   README from the installed package during build; the scaffold adapter
   (`app/src/tapeRelay.js`) isolates this so only one file changes.
4. **Deadline is provisional** (8 Dec 06:59 WIB). The 30-min watch monitors it.
   Build target is the current deadline; if it moves later, the schedule relaxes.
5. **TapeCode is paid** — not used (see §4). No other paid dependency is in the
   scaffold. TapeRelay test-period storage is free within 5 GiB/circuit/node.

---

## 8. Update riset 2 Des 2026 — verdict "bisa win ga?" (riset lanjutan)

Riset lanjutan 2 Des 2026 (pencarian web + baca docs ViperX, TapeDeck, FabX,
tapeout.link, OKX). Temuan baru yang mengubah/menambah penilaian:

### 8.1 Yang baru ditemukan

- **Jalur DeWEB di aturan resmi = eksplisit.** Halaman OKX: proyek wajib "use
  TapeOut circuits, contracts, or onchain data on X Layer, **or run on X Layer
  DeWEB**". Jadi DeWEB saja SUDAH memenuhi syarat — ini jalur termudah yang
  tidak butuh sirkuit sama sekali. (§5 di atas menyebut DeWEB "stretch goal";
  koreksi: DeWEB adalah jalur compliance yang sah, bukan bonus.)
- **TapeDeck (gettapedeck.com, v0.1.23, macOS/Windows/Linux)** — browser desktop
  untuk DeWEB: pilih folder situs statis -> preview -> publish on-chain dalam
  satu klik, biaya ditampilkan di muka, ke X Layer atau BNB Chain. Ini cara
  tercepat menaruh app di DeWEB tanpa TapeCode (tanpa BEM). TapeDeck juga
  membuka tapecode.ai (TapeCode Plus).
- **TapeCode: harga kredit tidak dipublikasi.** Yang terkonfirmasi: pricing
  USD-denominated, bayar pakai BEM, bonus top-up +50% s.d. akhir 2026, butuh
  login wallet + saldo BEM. BEM ~$0,07–0,08 (100 BEM ≈ $7–8, per panduan
  TapeSwarm 30 Nov). Tidak ada angka pasti biaya per app — tetap PAID, tetap
  tidak dipakai (bangun sendiri + TapeDeck).
- **Template sirkuit LENGKAP sudah ada (ViperX, open source).** ViperX
  (docs.viperx.site) menaruh 4 sirkuit komparator NAND di X Layer mainnet
  (processor `0xb57b56034e2dc25161e2512CfC40b24EA3bee1Fb`, circuit ID 1–4:
  leverage ≤20x, slippage ≤2%, drawdown ≤25%, cooldown ≥10 dtk), digenerate
  pakai script Python `gen_comparator.py`, diverifikasi exhaustive terhadap
  semua 65.536 input, dijaga kontrak `TapeOutCircuitGuardian` yang memanggil
  `processor.eval` sebelum tiap trade. Repo + netlist publik. Artinya: jalur
  sirkuit BUKAN riset dari nol — polanya sudah terbukti jalan di mainnet
  16–17 Nov 2026, tinggal ganti ambang/aturan.
- **FabX (fabx.tech)** — "community miner" TapeOut di X Layer: makin ramping
  desain sirkuit + makin populer DeWEB-mu, makin banyak $FAB yang ditambang
  (7.200 FAB/hari, 99% ke miner terverifikasi). Bukan alat build, tapi insentif
  sampingan: app DeWEB yang ramai = mining FAB.
- **TapeSend** — messaging terenkripsi end-to-end, identitas = circuit
  container, multichain, tanpa bridge/server pusat. **TapeRelay** — storage
  file besar + messaging tanpa gas, masih testing di X Layer (lihat §2).
  **TapeAPI** — receipt bertanda tangan untuk AI call + MCP tools (lihat §3).
- **Biaya sirkuit di X Layer = OKB, sangat kecil.** Per post komunitas:
  harga satuan transistor 0,0001 OKB + protocol fee. Sirkuit 40 gate ≈
  0,004 OKB + fee ≈ hitungan sen. Evaluasi sirkuit gratis (read call).
  Factory TapeOut HANYA ada di X Layer mainnet (chain 196) — tidak ada di
  testnet, jadi sirkuit beneran butuh OKB mainnet (lihat risiko #1).
- **JANGAN ketuker token:** TAPEOUTX (0x16aa672dda63f5acd0de098c04c4a3e957d1eeee,
  X Layer) adalah memecoin terpisah, BUKAN token protokol. Token protokol =
  BEM (BNB Chain, 0x5ce033B2bFCa3Af30b3e8C8457DeaF776A8b695a, supply 21 jt).
- **Chain ID testnet:** dokumen resmi/BitGo bilang 195, tapi cek RPC langsung
  23 Nov membuktikan **1952** (0x7a0) live. Tetap pakai 1952 (lihat §6).
- **Pesaing yang sudah jadi:** ViperX (trading + 4 sirkuit, live mainnet
  16 Nov) dan FIZZL "presign-guard" (cek tx sebelum agent sign, bayar per cek
  dalam USDT) sudah masuk sebagai entri hackathon ini. Keduanya main di lane
  "agent safety" — validasi bahwa lane itu diminati juri, tapi juga berarti
  persaingan langsung di tema yang sama.

### 8.2 Konsep — validasi ulang (skor vs kriteria juri)

Kriteria juri: (1) nilai pengguna + potensi komersial, (2) inovasi,
(3) integrasi ekosistem (TapeOut/DeWEB/FabX/TapeCode/TapeKit/TapeSend),
(4) kesiapan produk + UX, (5) video demo ≤3 menit.

| # | Konsep | Inti TapeOut | Effort | Penilaian |
|---|---|---|---|---|
| **1** | **AgentProof (RENCANA AKTIF — scaffold sudah ada)** — receipt kerja agen yang bisa diverifikasi: file deliverable di-upload ke TapeRelay (chunk SHA-256), kontrak X Layer mencatat receipt `{rootHash, agentCircuitId, client, jobId, timestamp}`; siapa pun bisa verifikasi ulang | TapeRelay (X Layer native) + identitas circuit + kontrak X Layer | ~3 hari | **PILIHAN UTAMA, tetap.** Paling kecil scope-nya dengan cerita TapeOut terkuat; masalahnya nyata (Sandi sendiri hidup dari kirim kerja agen ke klien); semua kriteria kena. Risiko utamanya tetap identitas upload TapeRelay (risiko #2) — mitigasi sudah disiapkan (adapter + hash lokal, cerita on-chain tidak tergantung detail API TapeRelay). |
| **2** | **Agent Guard (alternatif sirkuit, pola ViperX)** — sirkuit NAND di mainnet yang mengunci aturan belanja agen: maks per transaksi, cap harian, cooldown antar transfer; guardian contract memanggil `processor.eval` sebelum eksekusi; dashboard DeWEB | Sirkuit nyata di mainnet (template `gen_comparator.py` ViperX tinggal ganti ambang) + kontrak guardian + frontend DeWEB | ~3 hari | Cadangan kuat kalau TapeRelay mentok. Integrasi TapeOut paling "asli" (sirkuit beneran, bukan cuma storage). Kelemahan: tema agent-safety sudah diisi ViperX + FIZZL; butuh OKB mainnet di hari pertama; butuh baca repo ViperX untuk detail factory API (tidak ada quickstart resmi). |
| **3** | **Circuit Playground (fallback tercepat, DeWEB-only)** — simulator NAND interaktif + explorer/verifier sirkuit on-chain X Layer yang sudah ada (baca live via `processor.eval`); publish sebagai app DeWEB via TapeDeck | DeWEB hosting (memenuhi syarat sendirian) + baca data on-chain TapeOut | ~1,5–2 hari | Paling aman dan paling cepat jadi. Kelemahan: nilai pengguna lebih tipis (alat edukasi/devtool, bukan produk end-user); skor "nilai komersial" (kriteria 1) paling lemah. Dipakai hanya kalau konsep 1 dan 2 dua-duanya mentok di hari ke-2. |

Syarat MINIMAL supaya lolos "menggunakan TapeOut": salah satu dari (a) ≥1
sirkuit nyata di mainnet X Layer lewat factory + app/kontrak memanggil atau
mereferensikannya; (b) app jalan di DeWEB X Layer (publish via TapeDeck);
(c) app membaca/memakai data on-chain TapeOut (mis. live `processor.eval`).
AgentProof memenuhi (a)-via-identitas-circuit + kontrak X Layer + TapeRelay;
konsep 2 memenuhi (a) penuh; konsep 3 memenuhi (b)+(c).

### 8.3 Quickstart — berapa lama integrasi pertama yang minimal?

Tidak ada quickstart resmi langkah-demi-langkah yang ditemukan di pencarian
publik. Yang ada sebagai pengganti:
- **DeWEB (tercepat):** situs statis -> TapeDeck -> publish satu klik.
  Estimasi kerja agen: <1 hari untuk app statis yang sudah jadi + publish.
- **Sirkuit (pola ViperX):** generate netlist komparator pakai script Python
  -> verifikasi exhaustive -> deploy processor via factory -> guardian
  contract. Estimasi: 0,5 hari memahami repo ViperX + 0,5–1 hari adaptasi.
- **TapeRelay:** upload via `@taperelay/client` (npm, rilis 17 Nov); API
  pastinya dibaca dari README paket saat install (halaman npm 403 ke text
  fetcher). Estimasi: 0,5–1 hari untuk upload -> hash -> receipt end-to-end.
- **TapeCode:** klaim "ship dalam 10 menit" — tidak relevan, PAID.

### 8.4 VERDICT — bisa win ga?

**BISA — tapi target realistisnya slot tier 2/3 ($6.000–$10.000), bukan juara 1
($20.000).** Alasannya jujur:

Yang mendukung:
- 11 slot hadiah itu longgar: struktur 1/5/5 berarti proyek yang solid,
  jalan beneran, dan dipresentasikan rapi punya peluang nyata di 10 slot
  bawah — bukan cuma juara 1 yang diincar semua orang.
- Kompetisi sepi relatif: X Layer jauh lebih tidak ramai dari L2 besar; entri
  yang benar-benar selesai + video demo rapi sudah menyaring banyak peserta.
- Konsep AgentProof memakai TapeOut secara substantif (bukan tempelan):
  TapeRelay + identitas circuit + kontrak X Layer. Juri (tim X Layer +
  TapeOut) menghargai pemakaian ekosistem yang beneran.
- Scaffold sudah jadi (kontrak + app + rencana 3 hari) sejak 23 Nov — bukan
  mulai dari nol.

Yang menahan:
- Head start lawan: event buka 16 Okt; tim serius sudah bangun 6 minggu.
  ViperX dan FIZZL sudah live dan polished di lane yang berdekatan.
- Jendela build bentrok: ETHGlobal hacking mulai 4 Des 00:00 + build Long
  Tail 4–6 Des sudah booked di slot yang sama. AgentProof butuh 3 hari
  fokus — TIDAK BISA dikerjakan sambil lalu di sela dua build itu.
  **Koreksi jadwal: event sudah live sejak 16 Okt, jadi build boleh mulai
  SEKARANG (2 Des), bukan nunggu 4 Des.** Jalur yang masuk akal: mulai
  2 Des, selesai 4–5 Des, video + submit 6–7 Des — sebelum crunch ETHGlobal
  paling parah. Kalau nunggu 4 Des, praktis tinggal sisa-sisa slot.
- OKB mainnet (risiko #1) belum terpecahkan: deploy mainnet butuh OKB asli
  (kecil, hitungan sen–dolar) tapi tidak ada yang pegang OKB; beli butuh go
  Aa + jalur (CEX OKX / DEX). Fallback testnet + catatan di form tetap ada.
- Demo Day shortlist itu OFFLINE (lokasi/tanggal tidak diumumkan) — kalau
  masuk shortlist, kehadiran fisik mungkin jadi syarat. Belum jelas.
- **Payout TIDAK lump-sum tunai cepat:** hadiah dibayar BERTAHAP sesuai
  milestone yang disepakati per tim (sumber: grants.watch + teapaw). Jadi
  kalaupun menang, ini BUKAN duit cair Desember — ekspektasi harus dijaga.

Syarat "go" minimal:
1. Mulai build 2 Des (hari ini), bukan 4 Des — slot 4–6 Des sudah bentrok.
2. Hari pertama: bereskan risiko #2 (uji upload TapeRelay). Kalau mentok di
   akhir hari ke-1, pindah ke konsep 2 (sirkuit pola ViperX) — jangan
   berlarut-larut.
3. OKB: coba jalur gratis dulu (Telegram support resmi); beli hanya kalau
   Aa kasih go eksplisit dan hanya sejumlah kecil untuk gas.
4. Video demo ≤3 menit (Inggris, sinkron) direkam sebelum 6 Des; submit
   via Google Form sebelum 8 Des 06:59 WIB.

Kalau keempat syarat di atas tidak terpenuhi (terutama #1 — tidak ada slot
fokus 3 hari), verdict berubah jadi **TIDAK FEASIBLE minggu ini** dan
AgentProof sebaiknya ditunda ke hackathon berikutnya, bukan dipaksakan
setengah jadi.

### 8.5 Sumber (tambahan 2 Des 2026)

- OKX Build X Series (aturan resmi): https://web3.okx.com/xlayer/build-x-series
- ViperX TapeOut guardian + smart contracts (template sirkuit):
  https://docs.viperx.site/security/tapeout-guardian ,
  https://docs.viperx.site/security/smart-contracts
- TapeDeck (publish DeWEB satu klik): https://gettapedeck.com/
- FabX: https://fabx.tech/
- Navigasi ekosistem TapeOut: https://tapeout.link/
- Panduan pemula TapeOut (tape4fun): https://tape4fun.com/en/index.html
- TapeOut overview (Odaily, EN): https://www.odaily.news/en/post/5213070
- TapeOut overview (PANews, EN): https://panews.io/articles/01a00fee-e4d2-718b-803f-c833cb4d36ce
- Weekly report TapeOut 12–18 Okt (TapeCode audit Salus, bonus kredit,
  Foundation grants): https://teletype.in/@wessd6/tapeoutweekrep
- FIZZL presign-guard (entri pesaing, lane agent-safety):
  https://projects.fizzl.eu/
- Faucet OKB testnet resmi: https://www.okx.com/xlayer/faucet (0,2 OKB/hari)
- TapeKit GitHub: https://github.com/TapeOutProtocol/TapeKit
- TapeAPI docs: https://tapeapi.fun/docs/en/public-api
- Grants listing (payout bertahap, eligibility):
  https://grants.watch/programs/x-layer-tapeout-accelerate
