# TapeRelay upload test — Day 1, risk #1 (risiko #2 di RESEARCH.md §7)

Tanggal: 2 Des 2026. Paket: `@taperelay/client` **0.1.0-test.132**
(`npm install` sukses, 89 packages; Node v24.22.1).
API dibaca dari `node_modules/@taperelay/client/README.md` + `src/*.mjs`
(paket ini TIDAK menyertakan file `.d.ts` — plain ES modules; nama fungsi /
parameter / return value di bawah disalin dari source).

## Jawaban singkat

**Upload GRATIS ke relay1 tidak bisa jalan tanpa identitas — MENTOK di gerbang
auth, BUKAN di biaya.** Upload/claim WAJIB membawa auth bertanda tangan yang
terikat ke nama circuit TapeOut + wallet holder-nya. Tanpa itu relay menolak
(terbukti live: unsigned claim → `400 bad-address`). Tidak ada jalur upload
anonim/ephemeral di client ini; satu-satunya jalur tanpa circuit adalah
lapisan pesan gratis (`selfmsg.mjs`, identitas mandiri) — itu untuk pesan,
BUKAN untuk storage file.

Yang GRATIS dan sudah terbukti jalan: **download/verify tanpa auth** (unsigned
`GET /v1/objects/<sha>` + `readFile()` — tiap chunk diverifikasi SHA-256 oleh
client) dan **storage 5 GiB per circuit** di relay1 (lihat `/v1/info` di bawah).

## 1. API persis yang dipakai

Semua dari root export `@taperelay/client` (`src/taperelay.mjs`):

| Fungsi | Pemakaian di adapter | Keterangan |
|---|---|---|
| `createClient({ fetch?, now?, timeoutMs?, mirrors? })` | `createClient()` | Client HTTP ke satu node; `client.info(name)`, `client.upload(name, auth, bytes)`, `client.claim(name, auth, objects)`, `client.getObject(name, sha, { maxBytes })`, `client.has(name, sha)` |
| `planPublicFile(input, { name, contentType, wholeSha256, withManifest })` | `planPublicFile(bytes, { name: fileName, wholeSha256: true, withManifest: true })` | Hitung lokal (tanpa network): chunk hashes 1 MiB, index objects, manifest, **`fileId`** (= root hash). Input `Uint8Array` atau `Blob`. File harus ≥ 1 byte. |
| `uploadFile(client, name, auth, input, { plan, fileName, contentType, onProgress, signal, claim })` | `uploadFile(client, server, auth, bytes, { plan })` | Alur §6.3: claim per 1.000 objek → upload hanya yang `missing` → return `{ manifest, manifestJson, fileId, uploaded, claimed }`. Resume otomatis (objek yang sudah ada tidak di-upload ulang). |
| `readFile(client, servers, manifest, { start, end })` | `readFile(client, servers, manifest)` | Ambil index + tiap chunk (pindah server kalau 404/451/hash-mismatch), cek panjang index/chunk + whole-file SHA-256 dari manifest. Return `Uint8Array`. |
| `parseManifest(text)` | parse manifest JSON yang diambil via `getObject` | Validasi `checkManifest` (Files §3). |
| `shareLink({ base, circuit, envelope, fileKey \| keyServer, servers? })` | **TIDAK dipakai untuk file publik** | Hanya untuk envelope TERENKRIPSI (butuh `fileKey` 32-byte atau `keyServer`). File publik tidak punya share link di client ini — adapter mengembalikan manifest object URL sebagai gantinya (lihat §3). |
| `authorizeSession({ wallet, account, servers, now, seconds?, app?, scopes? })` + `sessionAuth(session)` | **Jalur auth #1 (belum dijalankan — butuh wallet)** | Holder wallet sign SATU EIP-712 `ScopedDelegation` (`account, sessionKey, servers, notBefore, expires, app, scopes`); session key random dibuat di client, max 24 jam, scope upload = `'objects'`. Tiap request lalu ditandatangani session key (`TR-Account/TR-Signature/...`, valid 300 dtk). |
| `eip1193Wallet(provider, address)` / `keyWallet(privateKey)` | **Jalur auth (belum dijalankan)** | Wallet adapter: `signTypedData(td)` via `eth_signTypedData_v4`. `keyWallet` hanya untuk test/CLI dengan private key holder. |
| `createDeveloperKey({ wallet, account, servers, now, days, note })` + `developerKeyAuth(key)` | **Jalur auth #2 (belum dijalankan)** | Developer key `trk1_…`, max 366 hari, shown once, revocable; juga butuh wallet sign (`DeveloperKey` EIP-712). Satu-satunya yang boleh bawa scope `release`. |
| `serversOf(createKernel(), '1.2.0')` + `readDiscovery(kernel, res, account)` | Belum dijalankan | Baca daftar server dari discovery file on-chain milik circuit (`.well-known/taperelay.json` di container circuit). Perlu kernel TapeKit + RPC — tidak dibutuhkan untuk test ini karena relay1 sudah diketahui. |
| `pricingView(pricing)` | dipakai di probe | Normalisasi `/v1/info`.pricing → `{ paid, known, url?, summary?, perGiBMonth? }`. |
| `starterPlan(chain, chainId)` / `starterRun(...)` | Hanya dibaca; fee dibaca via `eth_call` langsung | One-click circuit minimal di X Layer (chain 196): 2 tx — `tapeout` (netlist 1 instruksi REF) + `open` container. |

Konstanta: `CHUNK = 1.048.576` (1 MiB), `FANOUT = 32.766`, `MAX_MANIFEST = 16 KiB`.
Node default yang dipakai: **`relay1.taperelay.com:4246`** (fallback `:443`).

Contoh pemanggilan lengkap (saat sudah ada circuit + wallet — LANGKAH INI
BELUM DIJALANKAN, butuh wallet + OKB, lihat §2):

```js
import { createClient, createKernel, serversOf, eip1193Wallet,
         authorizeSession, sessionAuth } from '@taperelay/client';
import { uploadDeliverable, downloadAndVerify } from './src/tapeRelay.js';

const client = createClient();
const servers = await serversOf(createKernel(), '1.2.0'); // dari discovery on-chain
const wallet = eip1193Wallet(window.ethereum, holderAddress);
const session = await authorizeSession({ wallet, account: '1.2.0',
  servers, now: client.now(), scopes: ['objects'] }); // 1x sign wallet
const auth = sessionAuth(session);

const up = await uploadDeliverable(bytes, { fileName: 'audit-001.txt', auth, servers, client });
// up = { shareLink, rootHash: '0x…', fileId, manifestSha256, uploaded, claimed, server }

const ver = await downloadAndVerify(up.shareLink, up.rootHash, { client });
// ver = { bytes, matches: true/false, actualRootHash, manifest }
```

## 2. Apa syarat upload + berapa biayanya (hasil probe live 2 Des 2026)

### a. Syarat identitas (hard gate — TERBUKTI)

- Account HARUS nama circuit TapeOut, mis. `1.2.0` (on-chain `1.2.0.tape`).
  `authorizeSession` throw kalau `account` bukan nama circuit.
- Auth HARUS ditandatangani holder wallet (EIP-712 `ScopedDelegation`,
  domain `TapeRelay`, `chainId` = chain circuit — X Layer 196 → area 2).
  Alternatif: developer key `trk1_…` — tetap butuh wallet sign sekali saat
  pembuatan (`createDeveloperKey`).
- Bukti server-side: `client.claim('relay1.taperelay.com:4246', undefined, […])`
  (tanpa auth) → ditolak **`bad-address`, HTTP 400**. Adapter
  `uploadDeliverable` tanpa `auth` melempar SEBELUM network call (pesan error
  menjelaskan cara auth).
- TIDAK ada KYC di client maupun di `/v1/info` relay1. TIDAK ada TapeCode.
  TIDAK ada pembayaran di jalur upload itu sendiri (no gas untuk
  upload/download/message).

### b. Biaya storage (dari `GET /v1/info` relay1 — live, unsigned, gratis)

```json
"quota": { "storageBytes": 5368709120 },
"pricing": { "model": "paid",
  "summary": "5 GiB free per circuit; package: 5 GiB, 90 days, 0.005 BEM, on the console Nodes page" }
```

- **Dalam 5 GiB/circuit: GRATIS.** Di atas itu: paket 5 GiB / 90 hari =
  **0.005 BEM** (bayar di console Nodes page; BEM adalah token protokol di BNB
  Chain — TIDAK dibeli/dibayar di sini).
- Retensi dari info yang sama: `afterLastReferenceDays: 30`,
  `uploadDays: 30` — objek yang tidak lagi direferensikan bisa dihapus
  setelah 30 hari (catatan untuk desain receipt: receipt on-chain harus
  menyimpan referensi/manifest agar file tetap hidup — perlu dikonfirmasi ke
  docs saat build Day 2/3).

### c. Biaya circuit minimal (kalau proyek belum punya circuit)

Client menyediakan starter (`src/starter.mjs`, `STARTERS[196]`):
CPU resmi TAPELIQUID `0x69f663931209096037474d7c20402232e5c762ca`,
opener `0x536add8f30f03b69f6fbf29d425a816a0dc50106`. Dua tx X Layer mainnet.
Fee dibaca live 2 Des 2026 via `eth_call` (read-only) ke
`https://rpc.xlayer.tech`:

| Fee | Wei | OKB |
|---|---|---|
| `TAPEOUT_FEE()` | 1.300.000.000.000.000 | 0,0013 |
| Container `FEE()` (`open`) | 80.000.000.000.000.000 | 0,08 |
| **TOTAL (belum termasuk gas tx)** | **81.300.000.000.000.000** | **0,0813 OKB** |

- Ini langkah BERBAYAR (butuh wallet berisi OKB mainnet + 2x sign + gas) —
  **TIDAK dijalankan** sesuai aturan keras (no-pay / no wallet / no sign).
- Setelah circuit + container ada, upload dalam kuota 5 GiB gratis, tanpa gas.
- Catatan: harga OKB dalam USD tidak dihitung (di luar kebutuhan test ini).

### d. Yang dikembalikan upload (dari source `upload.mjs` — BUKAN dari live upload)

`uploadFile()` return `{ manifest, manifestJson, fileId, uploaded, claimed }`.
**Tidak ada field "share link" untuk file publik.** `fileId` = hash objek
index teratas = root hash file. Share link (`shareLink()`) hanya ada untuk
file TERENKRIPSI (butuh envelope + 32-byte file key). Adapter
`uploadDeliverable` mengembalikan:
`{ shareLink, rootHash (0x…), fileId, manifestSha256, manifest, manifestJson,
uploaded, claimed, server }`, dengan `shareLink` =
`https://<server>/v1/objects/<manifestSha256>` (unsigned GET ke manifest JSON
— ini yang dimasukkan ke `metadataURI` receipt).

## 3. Koreksi penting: konstruksi root hash

Scaffold lama menghitung root hash sebagai SHA-256 atas gabungan string HEX
chunk hash — **SALAH**. Konstruksi asli (Files §3, `files.mjs`
`indexObjectsOf`): gabungkan **byte mentah** (32-byte digest) tiap chunk hash,
lalu SHA-256. Satu chunk → fileId = hash chunk itu sendiri. > 32.766 chunk →
dua level index. `computeRootHash` di `src/tapeRelay.js` sudah diperbaiki
mengikuti konstruksi ini dan terverifikasi sama dengan `plan.fileId` client
(lihat §4).

## 4. Hasil test — `node test-taperelay.mjs` (16/16 PASS, 2 Des 2026)

Test memakai fake relay in-memory (implementasi `claim`/`upload`/`getObject`
dengan Map + verifikasi hash yang sama seperti client asli) untuk loop
upload→verify, plus probe live unsigned ke relay1. Tidak ada chain, wallet,
sign, atau pembayaran di test mana pun.

| # | Test | Hasil |
|---|---|---|
| 1 | `computeRootHash` == client `fileId` (file 53 byte) | PASS (`bf6582c1…`) |
| 2 | `computeRootHash` == client `fileId` (tepat 1 MiB, 1 chunk) | PASS (`523ed98c…`) |
| 3 | `computeRootHash` == client `fileId` (2,5 MiB, 3 chunk) | PASS (`5f6fb8d1…`) |
| 4 | `uploadDeliverable` → `fileId` + `rootHash` 0x | PASS (`rootHash=0x63eb39c0…a04c`) |
| 5 | `uploadDeliverable` → manifest shareLink | PASS (`https://relay1.taperelay.com:4246/v1/objects/0a96a140…`) |
| 6 | Upload menyimpan chunk+index+manifest | PASS (`uploaded=3, claimed=0`) |
| 7 | `downloadAndVerify` → `matches=true`, byte identik | PASS |
| 8 | File diubah 1 byte → root hash berbeda | PASS (`0x28c03e4a…`) |
| 9 | `downloadAndVerify` vs root hash file yang diubah → `matches=false` | PASS |
| 10 | Chunk yang disimpan dirusak → download throw `hash-mismatch` | PASS (client sendiri yang menangkap; bukan `matches=false`) |
| 11 | `uploadDeliverable` tanpa auth → throw sebelum network | PASS |
| 12 | Live `client.info(relay1)` unsigned | PASS (`servers=relay1.taperelay.com:4246, relay1.taperelay.com:443`) |
| 13 | Live kuota relay1 = 5 GiB/circuit | PASS (`5368709120`) |
| 14 | Live unsigned `has()` objek tak ada → `false` | PASS |
| 15 | Live unsigned `getObject()` objek tak ada → `not-found` 404 | PASS |
| 16 | Live unsigned `claim()` → ditolak server | PASS (`bad-address`, HTTP 400) |

File test: `app/test-taperelay.mjs` (jalankan: `node test-taperelay.mjs` dari
`app/`). Probe live mentah: `app/probe-taperelay.mjs`
(info + pricing + fee starter + unsigned claim).

## 5. Yang BELUM teruji (butuh circuit + wallet + 0,0813 OKB — di luar tugas ini)

- Upload BENAR-BENAR ke relay1 (butuh `authorizeSession` + wallet holder
  circuit). Adapter sudah siap; tinggal panggil contoh di §1 begitu circuit
  ada. Perkiraan biaya: **0 OKB / $0** untuk upload dalam kuota 5 GiB,
  setelah circuit dimiliki.
- `serversOf()` / discovery on-chain untuk circuit yang sebenarnya dipakai.
- Retensi 30 hari (`afterLastReferenceDays`) — apakah claim berkala /
  referensi receipt cukup untuk mempertahankan file; konfirmasi ke
  https://www.taperelay.com/developers saat build.

## 6. Implikasi untuk AgentProof (Day 1 → Day 2)

1. **Risiko #2 TERJAWAB — tapi ada harga masuk:** upload butuh circuit
   (identitas on-chain), BUKAN akun gratis anonim. Biaya minimal terukur:
   **0,0813 OKB + gas** (sekali, per circuit proyek) — jauh di bawah
   kekhawatiran awal, tapi tetap butuh OKB mainnet (risiko #1 yang sama
   dengan deploy kontrak) + 1x sign wallet holder.
2. **Cerita on-chain tetap utuh:** root hash dihitung lokal dan diverifikasi
   independen dari upload — receipt tetap valid meski upload dilakukan belakangan.
3. **Alternatif kalau circuit mentok:** konsep 2 (Agent Guard, pola ViperX)
   atau konsep 3 (DeWEB-only via TapeDeck) dari RESEARCH.md §8.2 — keduanya
   tidak butuh TapeRelay upload.
4. **TODO Day 2 (UI):** `public/index.html` belum punya import map untuk
   bare specifier `@taperelay/client` — browser akan gagal resolve import di
   `src/tapeRelay.js` sampai import map ditambahkan.
5. **Tidak ada yang di-push ke GitHub.** File yang diubah/dibuat hanya di
   `app/` (lihat §7).

## 7. File yang diubah / dibuat

- `app/src/tapeRelay.js` — ditulis ulang: `uploadDeliverable` +
  `downloadAndVerify` memakai API asli; `computeRootHash` diperbaiki ke
  konstruksi Files §3; `toBytes32`/`normalizeRootHash`/`makeClient`/
  `serverNameOf`/`parseShareLinkArg`/`DEFAULT_SERVER` baru.
- `app/test-taperelay.mjs` — baru: 16 test (lokal + live unsigned + gate).
- `app/probe-taperelay.mjs` — baru: probe mentah (info/pricing/fee/claim).
- `app/package.json` — tidak diubah (sudah berisi `@taperelay/client`).
- `app/package-lock.json` + `app/node_modules/` — hasil `npm install`.
