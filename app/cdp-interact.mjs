// CDP interaction test: phone viewport (390x844), drive the real Issue and
// Verify buttons in the browser, print results. No wallet, no network
// beyond localhost (local-demo mode only).
// Usage: node cdp-interact.mjs <url>
const url = process.argv[2];
const chrome = process.env.CHROME || `${process.env.HOME}/.cache/ms-playwright/chromium-1255/chrome-linux64/chrome`;
const { spawn } = await import('node:child_process');
const proc = spawn(chrome, [
  '--headless=new', '--no-sandbox', '--disable-gpu', '--no-proxy-server',
  '--remote-debugging-port=9224', '--user-data-dir=/tmp/cdp-profile-int-' + Date.now(), 'about:blank',
], { stdio: 'ignore' });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let targets;
for (let i = 0; i < 40; i++) {
  try { targets = await (await fetch('http://127.0.0.1:9224/json')).json(); break; }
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
  if (d.method === 'Network.responseReceived' && d.params.response.status >= 400) logs.push(`HTTP ${d.params.response.status}: ${d.params.response.url}`);
});
await send('Runtime.enable');
await send('Network.enable');
await send('Page.enable');
await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
await send('Page.navigate', { url });
// Wait until the app module has run (banner no longer "Loading…").
for (let i = 0; i < 40; i++) {
  const ready = await evalJs(`document.getElementById('modeBanner').innerText.startsWith('Loading') ? 'no' : 'yes'`);
  if (ready === 'yes') break;
  await sleep(500);
}

// Issue flow: attach a File, fill fields, click.
await evalJs(`(() => {
  const f = new File(['AgentProof phone-viewport deliverable\\n'.repeat(20)], 'phone-test.txt', { type: 'text/plain' });
  const dt = new DataTransfer(); dt.items.add(f);
  document.getElementById('file').files = dt.files;
  document.getElementById('circuit').value = '1.2.0';
  document.getElementById('job').value = 'phone-001';
  document.getElementById('issueBtn').click();
  return 'clicked';
})()`);
await sleep(4000);
const issueOut = await evalJs(`document.getElementById('issueOut').innerText`);
console.log('--- ISSUE OUT ---\n' + issueOut);
const stored = await evalJs(`localStorage.getItem('agentproof.localReceipts.v1')`);
console.log('--- LOCAL RECEIPTS ---\n' + stored);

// Verify flow: receipt demo-0.
await evalJs(`(() => { document.getElementById('receiptId').value = 'demo-0'; document.getElementById('verifyBtn').click(); return 'clicked'; })()`);
await sleep(4000);
const verifyOut = await evalJs(`document.getElementById('verifyOut').innerText`);
console.log('--- VERIFY OUT ---\n' + verifyOut);
const overflow = await evalJs(`({ scrollW: document.documentElement.scrollWidth, innerW: window.innerWidth })`);
console.log('--- VIEWPORT 390px ---', JSON.stringify(overflow));
console.log('--- CONSOLE/NET ISSUES ---\n' + (logs.join('\n') || '(none)'));
proc.kill('SIGKILL');
process.exit(0);
