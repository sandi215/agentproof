# Day 2 — Deploy testnet + E2E testnet (2 Des 2026, ~08:20 WIB)

## Deploy — BERHASIL
- Jaringan: X Layer Testnet, chain 1952, RPC https://testrpc.xlayer.tech
- Kontrak: `0x47800f60e6b135813Ff3fa68fe3cD3AF50C6264f`
- Tx deploy: `0x476fb0d99e88213487d05a57a6c658cefde0a70465d1cbe602d0b2445e7d456e`
- Blok: 47715631, status 1 (success), gas 741.346 @ 0,02 gwei
- Biaya deploy: 0,000014826920741346 OKB (jauh di bawah estimasi dry-run 0,0193 OKB —
  estimasi lama pakai asumsi 20 gwei, harga gas testnet nyata 0,02 gwei)
- Deployer: wallet agen 0x83291a838d361a2cB73869EB26ED9Fa140F0256D (faucet 0,2 OKB)
- Saldo setelah deploy + 3x issueReceipt: 0,199966637558331878 OKB
- Verifikasi on-chain: `eth_getCode` non-empty, `cast receipt` status 1,
  `nextReceiptId()` live (0 → 2 setelah 2x issue; 3 receipt total di akhir Day 2)

## Kendala di tengah jalan (sudah diatasi)
1. `deployments-testnet.json` mengasumsikan key di `['privateKey']`, padahal
   keystore `~/workspace/testnet/agent-wallet.json` menaruhnya di
   `data[0].private_key`. Perintah deploy diperbaiki — key TIDAK PERNAH dicetak.
2. RPC testnet `testrpc.xlayer.tech` load-balanced antar node yang lag:
   - `nextReceiptId` sempat baca nilai basi (run E2E ke-2 membaca receipt 0,
     bukan receipt 1 miliknya sendiri — ketahuan karena isinya identik).
   - `eth_getLogs` dibatasi range 100 blok DAN menolak range yang melewati tip
     node yang lag ("block is out of range").
   - Perbaikan: receipt id diambil dari log `ReceiptIssued` di tx receipt
     sendiri (deterministik); `getReceipt` di-poll sampai node-nya catch-up;
     `getLogs` ditanya tepat di blok issue + retry. UI Browse (`app/src/app.js`)
     juga diperbaiki: chunk 100 blok mundur dari latest + retry per chunk.

## E2E testnet — 12/12 PASS (`npm run e2e-testnet`, app/scripts/e2e-testnet.mjs)
- Upload local-demo TapeRelay → rootHash cocok
- issueReceipt on-chain (receipt #2, tx
  `0x6142a4c2821c8dedf167e7b4fafe50093f24f29a6fffac193efd6eae288b7083`,
  blok 47715772)
- getReceipt cocok (rootHash, circuit 1.2.0, job testnet-demo-001, agent = deployer)
- verifyReceipt(rootHash) = true; verifyReceipt(tampered) = false
- downloadAndVerify matches = true; vs tampered rootHash = false
- getLogs menemukan 1 ReceiptIssued event
- Bukti tersimpan: `contracts/testnet-receipt-001.json`
  (berisi receipt TERBARU, id 2 — nama file "001" adalah artefak demo pertama)
- Receipt lain di kontrak yang sama: #0 tx
  `0xc74441745d2a936072f976f5e5bba923836e268978f9c85f831b6613996222a0`
  (blok 47715684), #1 tx
  `0xc2b01bb65a773878ecbf0b70e07f64b1e53fd8afc9501fc498d2f9e2a6e46d42`
  (blok 47715705)

## Config UI
- `npm run sync-config` jalan: `app/src/config.js` testnet terisi alamat kontrak.
  Mainnet tetap kosong (belum deploy — sesuai aturan).

## Yang TIDAK disentuh (sesuai aturan)
- Mainnet 196: tidak deploy, tidak sign, tidak ada circuit TapeOut mainnet.
- TapeRelay live: tetap tertahan di gerbang circuit mainnet (~0,0813 OKB).
  Upload di E2E ini pakai local-demo relay, sama seperti demo headless Day 1.
- Tidak beli OKB, tidak push GitHub.

## Sisa untuk Day 3
- Video demo ≤3 menit (narasi + teks layar Bahasa Inggris, sinkron) — pakai
  receipt testnet #2 sebagai bukti live di video.
- Repo publik di GitHub (sandi215) + README final.
- Submit via Google Form sebelum 8 Des 2026 06:59 WIB:
  repo, alamat kontrak testnet, link receipt/explorer, video.
- Keputusan terbuka: mainnet deploy butuh OKB mainnet (belum ada) — kalau tidak
  ada jalur gratis, submit dengan kontrak testnet + catatan (sudah disiapkan
  sejak README).
