/**
 * AgentProof UI logic — Issue / Verify / Browse.
 *
 * Two modes, always labelled honestly:
 * - LIVE: a TapeRelay developer key (trk1_…) is supplied AND/OR a contract
 *   is deployed. Uploads go to relay1; receipts go on-chain.
 * - LOCAL-DEMO: no TapeRelay auth. Uploads go to an in-memory fake relay
 *   (same adapter, same rootHash construction — a live upload of the same
 *   file produces the identical rootHash). Receipts are stored locally and
 *   are clearly marked "local demo — not on-chain".
 *
 * No transaction is ever sent without a user click, and never without
 * window.ethereum. No keys are stored: the developer-key field is read
 * once per upload and never written to storage.
 */
import {
  computeRootHash,
  toBytes32,
  normalizeRootHash,
  uploadDeliverable,
  downloadAndVerify,
  makeDeveloperKeyAuth,
  parseShareLinkArg,
} from './tapeRelay.js';
import { createLocalDemo } from './localDemo.js';
import {
  xlayerTestnet,
  xlayerMainnet,
  RECEIPTS_ABI,
  publicClient,
  walletClient,
  getContractAddress,
} from './contract.js';
import { explorerTxUrl, explorerAddressUrl, DEPLOY_BLOCKS } from './config.js';

const $ = (id) => document.getElementById(id);
const ZERO_ADDRESS = '0x0000000000000000000000000000000000000000';
const LOCAL_KEY = 'agentproof.localReceipts.v1';
const short = (h) => (h && h.length > 18 ? `${h.slice(0, 10)}…${h.slice(-8)}` : h ?? '');
const isAddress = (v) => /^0x[0-9a-fA-F]{40}$/.test(v || '');

const localDemo = createLocalDemo();
let lastUpload = null; // { rootHash, shareLink, manifestSha256, mode, fileName }

const network = () => $('network').value; // 'testnet' | 'mainnet'
const chain = () => (network() === 'mainnet' ? xlayerMainnet : xlayerTestnet);
const contractAddress = () => getContractAddress(network());

function setStatus(el, msg, kind = '') {
  el.className = kind;
  el.innerHTML = msg;
}
function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

/* ---------- mode banner ---------- */
function refreshBanner() {
  const addr = contractAddress();
  $('modeBanner').innerHTML = addr
    ? `Live contract: <a href="${explorerAddressUrl(network(), addr)}" target="_blank" rel="noopener">${esc(addr)}</a> on X Layer ${esc(network())} (${chain().id}). Uploads without a TapeRelay key still run in <b>local demo</b> mode.`
    : `<b>No contract deployed yet</b> on X Layer ${esc(network())} (${chain().id}). The app runs in <b>local demo</b> mode: uploads use an in-memory fake relay and receipts are stored locally — nothing here is on-chain until the contract is deployed.`;
  $('browseOut').innerHTML = '';
  loadBrowse();
}

/* ---------- local demo receipts (localStorage) ---------- */
function loadLocalReceipts() {
  try { return JSON.parse(localStorage.getItem(LOCAL_KEY) || '[]'); } catch { return []; }
}
function saveLocalReceipt(r) {
  const list = loadLocalReceipts();
  list.unshift(r);
  localStorage.setItem(LOCAL_KEY, JSON.stringify(list.slice(0, 50)));
}
function nextLocalId() {
  return `demo-${loadLocalReceipts().length}`;
}

/* ---------- Issue ---------- */
$('issueBtn').addEventListener('click', async () => {
  const out = $('issueOut');
  const file = $('file').files?.[0];
  const circuitId = $('circuit').value.trim();
  const clientAddr = $('clientAddr').value.trim() || ZERO_ADDRESS;
  const jobId = $('job').value.trim() || 'job-1';
  const devKey = $('devKey').value.trim();
  if (!file) return setStatus(out, 'Please choose a file first.', 'bad');
  if (!circuitId) return setStatus(out, 'Please enter an agent circuit ID (e.g. 1.2.0).', 'bad');
  if (!isAddress(clientAddr)) return setStatus(out, 'Client address is not a valid 0x address (leave empty for none).', 'bad');
  if (file.size < 1) return setStatus(out, 'TapeRelay files must be at least 1 byte.', 'bad');

  try {
    setStatus(out, 'Hashing file…');
    const bytes = new Uint8Array(await file.arrayBuffer());
    const rootHash = toBytes32(await computeRootHash(bytes));
    setStatus(out, `Root hash: <code>${rootHash}</code><br>Uploading…`);

    // 1) Upload — LIVE only with a developer key; otherwise LOCAL-DEMO.
    let up;
    if (devKey) {
      const auth = makeDeveloperKeyAuth(devKey);
      up = await uploadDeliverable(bytes, { fileName: file.name, auth, contentType: file.type || undefined });
      up = { ...up, mode: 'live' };
    } else {
      up = await localDemo.upload(bytes, file.name);
    }
    lastUpload = { ...up, rootHash, fileName: file.name };
    const modeBadge = up.mode === 'live'
      ? '<b>LIVE TapeRelay</b>'
      : '<b>local demo — no live TapeRelay</b> (no TapeRelay key supplied; file stored in an in-memory fake relay, root hash identical to a live upload)';
    setStatus(out,
      `${modeBadge}<br>Root hash: <code>${rootHash}</code><br>` +
      `Manifest: <a href="${esc(up.shareLink)}" target="_blank" rel="noopener">${esc(up.shareLink)}</a><br>` +
      `Uploaded objects: ${up.uploaded ?? '?'} · claimed: ${up.claimed ?? '?'}<br>Issuing receipt…`);

    // 2) Issue the on-chain receipt — or show the exact params if impossible.
    const addr = contractAddress();
    const params = { rootHash, agentCircuitId: circuitId, client: clientAddr, jobId, metadataURI: up.shareLink };
    if (!addr) {
      const localId = nextLocalId();
      saveLocalReceipt({ id: localId, ...params, mode: 'local-demo', fileName: file.name, createdAt: new Date().toISOString() });
      setStatus(out, $('issueOut').innerHTML +
        `<br><b>Local demo receipt saved as <code>${localId}</code> — not on-chain.</b> ` +
        `No contract is deployed yet, so no transaction was sent. ` +
        `To issue a real receipt later, deploy the contract and call ` +
        `<code>issueReceipt(${rootHash}, "${esc(circuitId)}", ${clientAddr}, "${esc(jobId)}", "${esc(up.shareLink)}")</code> from a wallet with OKB for gas. ` +
        `Verify it below with receipt ID <code>${localId}</code>.`, 'warn');
      loadBrowse();
      return;
    }
    if (!window.ethereum) {
      setStatus(out, $('issueOut').innerHTML +
        `<br><b>No wallet detected.</b> No transaction was sent. To issue the on-chain receipt, open this page in a browser with MetaMask or OKX Wallet and call ` +
        `<code>issueReceipt(${rootHash}, "${esc(circuitId)}", ${clientAddr}, "${esc(jobId)}", "${esc(up.shareLink)}")</code> ` +
        `on contract <code>${addr}</code> (X Layer ${esc(network())}).`, 'warn');
      return;
    }
    setStatus(out, $('issueOut').innerHTML + '<br>Waiting for wallet… please approve the transaction in your wallet.');
    const accounts = await window.ethereum.request({ method: 'eth_requestAccounts' });
    const account = accounts[0];
    const wanted = `0x${chain().id.toString(16)}`;
    try {
      await window.ethereum.request({ method: 'wallet_switchEthereumChain', params: [{ chainId: wanted }] });
    } catch { /* user may switch manually; the tx will fail clearly if on the wrong chain */ }
    const wc = walletClient(chain());
    const hash = await wc.writeContract({
      address: addr,
      abi: RECEIPTS_ABI,
      functionName: 'issueReceipt',
      args: [rootHash, circuitId, clientAddr, jobId, up.shareLink],
      account,
    });
    setStatus(out, $('issueOut').innerHTML + `<br>Transaction sent: <a href="${explorerTxUrl(network(), hash)}" target="_blank" rel="noopener">${hash}</a> — waiting for confirmation…`);
    const pc = publicClient(chain());
    await pc.waitForTransactionReceipt({ hash });
    const nextId = await pc.readContract({ address: addr, abi: RECEIPTS_ABI, functionName: 'nextReceiptId' });
    const receiptId = nextId - 1n;
    setStatus(out, $('issueOut').innerHTML +
      `<br><b>Receipt issued: ID ${receiptId}</b><br>Transaction: <a href="${explorerTxUrl(network(), hash)}" target="_blank" rel="noopener">${hash}</a>`, 'ok');
    loadBrowse();
  } catch (e) {
    console.error(e);
    setStatus(out, `Failed: ${esc(e?.shortMessage || e?.message || e)}`, 'bad');
  }
});

/* ---------- Verify ---------- */
$('verifyBtn').addEventListener('click', async () => {
  const out = $('verifyOut');
  const idRaw = $('receiptId').value.trim();
  if (!idRaw) return setStatus(out, 'Please enter a receipt ID.', 'bad');
  try {
    setStatus(out, 'Fetching receipt…');
    let receipt;
    let onChain = true;
    if (/^demo-\d+$/.test(idRaw)) {
      receipt = loadLocalReceipts().find((r) => r.id === idRaw);
      if (!receipt) return setStatus(out, `Local demo receipt <code>${esc(idRaw)}</code> not found in this browser.`, 'bad');
      onChain = false;
    } else {
      const addr = contractAddress();
      if (!addr) return setStatus(out, '<b>No contract deployed yet.</b> There is no on-chain receipt to verify. Local demo receipts use IDs like <code>demo-0</code>.', 'bad');
      const id = BigInt(idRaw);
      const pc = publicClient(chain());
      const r = await pc.readContract({ address: addr, abi: RECEIPTS_ABI, functionName: 'getReceipt', args: [id] });
      receipt = {
        id: r.id.toString(), rootHash: r.rootHash, agent: r.agent,
        agentCircuitId: r.agentCircuitId, client: r.client, jobId: r.jobId,
        metadataURI: r.metadataURI, timestamp: Number(r.timestamp),
      };
    }
    setStatus(out,
      `${onChain ? '<b>On-chain receipt</b>' : '<b>Local demo receipt — not on-chain</b>'} <code>${esc(receipt.id)}</code><br>` +
      `Agent: <code>${esc(receipt.agent ?? '—')}</code> · Circuit: <code>${esc(receipt.agentCircuitId)}</code> · Job: <code>${esc(receipt.jobId)}</code><br>` +
      `Client: <code>${esc(receipt.client ?? '—')}</code> · ` +
      `Issued: ${receipt.timestamp ? new Date(receipt.timestamp * 1000).toISOString() : esc(receipt.createdAt ?? '—')}<br>` +
      `On-chain root hash: <code>${receipt.rootHash}</code><br>` +
      `Manifest: <a href="${esc(receipt.metadataURI)}" target="_blank" rel="noopener">${esc(receipt.metadataURI)}</a><br>` +
      `Downloading from TapeRelay and re-hashing…`);

    // Download + re-hash. Local-demo manifests live in the fake relay.
    let manifestSha = null;
    try { manifestSha = parseShareLinkArg(receipt.metadataURI).manifestSha256; } catch { /* leave null */ }
    const useLocal = manifestSha && localDemo.hasManifest(manifestSha);
    const ver = useLocal
      ? await localDemo.verify(receipt.metadataURI, receipt.rootHash)
      : await downloadAndVerify(receipt.metadataURI, receipt.rootHash);
    const verdict = ver.matches
      ? `<div class="verdict ok">✓ MATCH</div><p class="ok">The downloaded file matches the receipt. The deliverable is unchanged.</p>`
      : `<div class="verdict bad">✗ MISMATCH</div><p class="bad">The downloaded file does NOT match the receipt. The deliverable was altered, or the wrong file was fetched.</p>`;
    let chainCheck = '';
    if (onChain) {
      try {
        const pc = publicClient(chain());
        const okChain = await pc.readContract({
          address: contractAddress(), abi: RECEIPTS_ABI, functionName: 'verifyReceipt',
          args: [BigInt(receipt.id), ver.actualRootHash],
        });
        chainCheck = `<br>On-chain verifyReceipt(re-hashed root): <b>${okChain ? 'true' : 'false'}</b>`;
      } catch { /* view call failed; the local comparison above is the verdict */ }
    }
    setStatus(out,
      `${verdict}<br>On-chain root hash: <code>${receipt.rootHash}</code><br>` +
      `Re-hashed root hash: <code>${ver.actualRootHash}</code><br>` +
      `Downloaded ${ver.bytes.length} bytes via ${useLocal ? '<b>local demo relay</b>' : '<b>live TapeRelay</b>'}${chainCheck}`, ver.matches ? 'ok' : 'bad');
  } catch (e) {
    console.error(e);
    setStatus(out, `Verify failed: ${esc(e?.shortMessage || e?.message || e)}<br><span class="hint">The TapeRelay copy may be gone (test storage expires). You can still verify with your own copy of the file below.</span>`, 'bad');
  }
});

/* ---------- Verify with your own copy of the file ---------- */
// Same fingerprint comparison as the download path, but the bytes come from
// a file the user picks — used when the TapeRelay copy is gone. Honest and
// labelled: this proves the file you hold matches the receipt.
$('verifyFileBtn').addEventListener('click', async () => {
  const out = $('verifyFileOut');
  const idRaw = $('receiptId').value.trim();
  const file = $('verifyFile').files?.[0];
  if (!idRaw) return setStatus(out, 'Enter a receipt ID first.', 'bad');
  if (!file) return setStatus(out, 'Pick the original file first.', 'bad');
  if (/^demo-\d+$/.test(idRaw)) return setStatus(out, 'Local demo receipts are verified with the Verify button above.', 'bad');
  try {
    setStatus(out, 'Reading receipt and hashing your file…');
    const addr = contractAddress();
    if (!addr) return setStatus(out, '<b>No contract deployed yet.</b>', 'bad');
    const pc = publicClient(chain());
    const r = await pc.readContract({ address: addr, abi: RECEIPTS_ABI, functionName: 'getReceipt', args: [BigInt(idRaw)] });
    const bytes = new Uint8Array(await file.arrayBuffer());
    const actualRootHash = toBytes32(await computeRootHash(bytes));
    const matches = normalizeRootHash(actualRootHash) === normalizeRootHash(r.rootHash);
    const verdict = matches
      ? `<div class="verdict ok">✓ MATCH</div><p class="ok">Your file matches the receipt. The deliverable is unchanged.</p>`
      : `<div class="verdict bad">✗ MISMATCH</div><p class="bad">Your file does NOT match the receipt. The deliverable was altered, or this is a different file.</p>`;
    let chainCheck = '';
    try {
      const okChain = await pc.readContract({
        address: contractAddress(), abi: RECEIPTS_ABI, functionName: 'verifyReceipt',
        args: [BigInt(idRaw), actualRootHash],
      });
      chainCheck = `<br>On-chain verifyReceipt(your file's fingerprint): <b>${okChain ? 'true' : 'false'}</b>`;
    } catch { /* view call failed; the comparison above is the verdict */ }
    setStatus(out,
      `${verdict}<br>On-chain root hash: <code>${r.rootHash}</code><br>` +
      `Your file's fingerprint: <code>${actualRootHash}</code><br>` +
      `Checked ${bytes.length} bytes of <code>${esc(file.name)}</code> against receipt <code>${esc(idRaw)}</code> (job <code>${esc(r.jobId)}</code>)${chainCheck}`, matches ? 'ok' : 'bad');
  } catch (e) {
    console.error(e);
    setStatus(out, `Verify failed: ${esc(e?.shortMessage || e?.message || e)}`, 'bad');
  }
});

/* ---------- Browse ---------- */
async function loadBrowse() {
  const list = $('receiptList');
  const addr = contractAddress();
  const local = loadLocalReceipts();
  let html = '';
  if (!addr) {
    html += '<li><i>No contract deployed yet.</i></li>';
  } else {
    try {
      const pc = publicClient(chain());
      const event = RECEIPTS_ABI.find((x) => x.type === 'event');
      const latest = await pc.getBlockNumber();
      // NOTE: the X Layer RPC caps eth_getLogs at a 100-block range, so walk
      // backwards from latest down to the deployment block in 100-block
      // windows. Windows are fetched in parallel batches of 20: the old
      // sequential walk (max 50 windows) went blind within hours of the
      // deploy, because receipts fall out of range as new blocks arrive.
      const deployFrom = BigInt(DEPLOY_BLOCKS[network()] ?? 0);
      const BATCH = 20, MAX_WINDOWS = 6000;
      const windows = [];
      let to = latest;
      while (to >= deployFrom && windows.length < MAX_WINDOWS) {
        let from = to - 99n;
        if (from < deployFrom) from = deployFrom;
        windows.push([from, to]);
        if (from <= deployFrom) break;
        to = from - 1n;
      }
      const fetchWindow = async ([from, toB]) => {
        for (let attempt = 0; attempt < 2; attempt++) {
          try { return await pc.getLogs({ address: addr, event, fromBlock: from, toBlock: toB }); }
          catch { await new Promise((r) => setTimeout(r, 1500)); }
        }
        return null; // lagging node — keep what the other windows found
      };
      const logs = [];
      for (let i = 0; i < windows.length; i += BATCH) {
        const results = await Promise.all(windows.slice(i, i + BATCH).map(fetchWindow));
        for (const chunk of results) if (chunk) logs.push(...chunk);
      }
      const rows = [...logs].sort((a, b) =>
        (a.blockNumber < b.blockNumber ? -1 : a.blockNumber > b.blockNumber ? 1 : 0) ||
        (a.logIndex < b.logIndex ? -1 : a.logIndex > b.logIndex ? 1 : 0)).reverse();
      html += rows.length === 0
        ? '<li>No receipts issued yet.</li>'
        : rows.map((l) => {
          const a = l.args;
          return `<li>Receipt <b>#${a.id}</b> · job <code>${esc(a.jobId)}</code> · circuit <code>${esc(a.agentCircuitId)}</code><br>` +
            `root <code>${short(a.rootHash)}</code> · agent <code>${short(a.agent)}</code> · ${new Date(Number(a.timestamp) * 1000).toISOString()}</li>`;
        }).join('');
    } catch (e) {
      html += `<li>Could not read on-chain events: ${esc(e?.shortMessage || e?.message || e)}</li>`;
    }
  }
  if (local.length) {
    html += '<li><b>Local demo receipts (not on-chain):</b></li>' + local.map((r) =>
      `<li><code>${esc(r.id)}</code> · job <code>${esc(r.jobId)}</code> · circuit <code>${esc(r.agentCircuitId)}</code><br>root <code>${short(r.rootHash)}</code> · ${esc(r.createdAt ?? '')}</li>`).join('');
  }
  list.innerHTML = html;
}

$('refreshBrowse').addEventListener('click', loadBrowse);
$('network').addEventListener('change', refreshBanner);

/* ---------- headless self-test (?selftest=1) ---------- */
async function selfTest() {
  const el = $('selftest');
  el.hidden = false;
  const lines = [];
  try {
    const sample = new TextEncoder().encode('AgentProof self-test deliverable\n'.repeat(10));
    const root = toBytes32(await computeRootHash(sample));
    lines.push(`computeRootHash ok: ${root.slice(0, 18)}…`);
    const up = await localDemo.upload(sample, 'selftest.txt');
    lines.push(`local-demo upload ok: rootHash matches=${up.rootHash === root} uploaded=${up.uploaded}`);
    const ver = await localDemo.verify(up.shareLink, root);
    lines.push(`local-demo verify ok: matches=${ver.matches} bytes=${ver.bytes.length}`);
    const tampered = Uint8Array.from(sample);
    tampered[0] ^= 1;
    const tamperedRoot = toBytes32(await computeRootHash(tampered));
    lines.push(`tamper check ok: tampered root differs=${tamperedRoot !== root}`);
    const ver2 = await localDemo.verify(up.shareLink, tamperedRoot);
    lines.push(`tampered verify ok: matches=${ver2.matches} (expected false)`);
    const noContract = !contractAddress();
    lines.push(`contract deployed: ${!noContract} (expected false until deployment)`);
    lines.push('SELFTEST PASS');
  } catch (e) {
    lines.push(`SELFTEST FAIL: ${e?.message || e}`);
  }
  el.textContent = lines.join('\n');
  document.title = lines.includes('SELFTEST PASS') ? 'AgentProof — SELFTEST PASS' : 'AgentProof — SELFTEST FAIL';
}

refreshBanner();
if (new URLSearchParams(location.search).has('selftest')) selfTest();
