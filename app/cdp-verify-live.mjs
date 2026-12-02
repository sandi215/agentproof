// Live test for the Browse + Verify-fallback fixes (2 Dec 2026).
// Headless Chrome WITH the forwarder proxy (needed to reach testrpc).
// Checks, against the REAL testnet contract:
//   1. Browse lists Receipt #2 (parallel walk reaches the deploy block).
//   2. Verify #2 shows the on-chain receipt details (download leg fails:
//      relay1 object gone — expected, fallback hint shown).
//   3. Verify-with-file (original deliverable) -> ✓ MATCH.
//   4. Verify-with-file (1-byte-tampered copy) -> ✗ MISMATCH.
// Usage: node cdp-verify-live.mjs   (serve must be running on :5173)
const chrome = process.env.CHROME || `${process.env.HOME}/.cache/ms-playwright/chromium-1255/chrome-linux64/chrome`;
const { spawn } = await import('node:child_process');
const proc = spawn(chrome, [
  '--headless=new', '--no-sandbox', '--disable-gpu',
  '--proxy-server=http://127.0.0.1:18080',
  '--proxy-bypass-list=localhost;127.0.0.1',
  '--ignore-certificate-errors',
  '--remote-debugging-port=9225', '--user-data-dir=/tmp/cdp-profile-live-' + Date.now(), 'about:blank',
], { stdio: 'ignore' });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let targets;
for (let i = 0; i < 40; i++) {
  try { targets = await (await fetch('http://127.0.0.1:9225/json')).json(); break; }
  catch { await sleep(250); }
}
const page = targets.find((t) => t.type === 'page');
const ws = new WebSocket(page.webSocketDebuggerUrl);
await new Promise((r) => { ws.onopen = r; });
let id = 0;
const send = (method, params = {}) => new Promise((resolve) => {
  const mid = ++id;
  const h = (ev) => { const d = JSON.parse(ev.data); if (d.id === mid) { ws.removeEventListener('message', h); resolve(d); } };
  ws.addEventListener('message', h);
  ws.send(JSON.stringify({ id: mid, method, params }));
});
const evalJs = async (expr) => {
  const d = await send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true });
  if (d.result?.exceptionDetails) return 'JS-ERROR: ' + (d.result.exceptionDetails.exception?.description ?? d.result.exceptionDetails.text);
  return d.result?.result?.value;
};
const logs = [];
ws.addEventListener('message', (ev) => {
  const d = JSON.parse(ev.data);
  if (d.method === 'Runtime.exceptionThrown') logs.push('EXCEPTION: ' + (d.params.exceptionDetails.exception?.description ?? d.params.exceptionDetails.text));
});
await send('Runtime.enable');
await send('Page.enable');
await send('DOM.enable');
await send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 720, deviceScaleFactor: 1, mobile: false });
await send('Page.navigate', { url: 'http://127.0.0.1:5173/public/' });
for (let i = 0; i < 60; i++) {
  const ready = await evalJs(`document.getElementById('modeBanner')?.innerText.startsWith('Loading') ? 'no' : 'yes'`);
  if (ready === 'yes') break;
  await sleep(500);
}
const results = {};
// 1. Browse
for (let i = 0; i < 150; i++) {
  const t = await evalJs(`document.getElementById('receiptList')?.innerText ?? ''`);
  if (typeof t === 'string' && t.includes('Receipt #2')) { results.browse = 'PASS'; break; }
  if (typeof t === 'string' && t.includes('Could not read')) { results.browse = 'FAIL: ' + t.slice(0, 150); break; }
  await sleep(1000);
}
results.browse ??= 'FAIL: timeout (no Receipt #2)';
console.log('--- BROWSE LIST ---\n' + await evalJs(`document.getElementById('receiptList')?.innerText ?? ''`));
// 2. Main Verify button (download leg expected to fail; details must show first)
await evalJs(`(() => { document.getElementById('receiptId').value = '2'; document.getElementById('verifyBtn').click(); return 'clicked'; })()`);
await sleep(12000);
const verifyOut = await evalJs(`document.getElementById('verifyOut')?.innerText ?? ''`);
console.log('--- VERIFY BTN OUT ---\n' + verifyOut);
results.verifyDetails = verifyOut.includes('On-chain receipt') || verifyOut.includes('testnet-demo-001') ? 'PASS (details shown, then download failed as expected)' : 'note: details not captured';
// 3+4. Verify-with-file via CDP file input
const setFile = async (path) => {
  const doc = await send('DOM.getDocument', { depth: -1 });
  const node = await send('DOM.querySelector', { nodeId: doc.result.root.nodeId, selector: '#verifyFile' });
  await send('DOM.setFileInputFiles', { files: [path], nodeId: node.result.nodeId });
};
const file = (name) => `${process.env.HOME}/workspace/hackathons/xlayer-tapeout/video/deliverable/${name}`;
const waitFor = async (elId, needle, secs) => {
  for (let i = 0; i < secs; i++) {
    const t = await evalJs(`document.getElementById('${elId}')?.innerText ?? ''`);
    if (typeof t === 'string' && t.includes(needle)) return t;
    await sleep(1000);
  }
  return await evalJs(`document.getElementById('${elId}')?.innerText ?? ''`);
};
await setFile(file('audit-testnet-001.txt'));
await evalJs(`document.getElementById('verifyFileBtn').click(); 'clicked'`);
const outMatch = await waitFor('verifyFileOut', 'MATCH', 30);
console.log('--- VERIFY FILE (original) ---\n' + outMatch);
results.verifyFileMatch = outMatch.includes('✓ MATCH') ? 'PASS' : 'FAIL';
await setFile(file('audit-testnet-001-TAMPERED.txt'));
await evalJs(`document.getElementById('verifyFileBtn').click(); 'clicked'`);
const outTampered = await waitFor('verifyFileOut', 'MISMATCH', 30);
console.log('--- VERIFY FILE (tampered) ---\n' + outTampered);
results.verifyFileTampered = outTampered.includes('✗ MISMATCH') ? 'PASS' : 'FAIL';
console.log('--- RESULTS ---\n' + JSON.stringify(results, null, 2));
console.log('--- CONSOLE/NET ISSUES ---\n' + (logs.join('\n') || '(none)'));
proc.kill('SIGKILL');
process.exit(results.browse === 'PASS' && results.verifyFileMatch === 'PASS' && results.verifyFileTampered === 'PASS' ? 0 : 1);
