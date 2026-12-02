// Minimal CDP driver: load a URL in headless Chrome, capture console +
// exceptions, dump the resulting DOM. Uses Node's built-in WebSocket.
// Usage: node cdp-check.mjs <url> [waitMs]
const url = process.argv[2];
const waitMs = Number(process.argv[3] || 8000);
const chrome = process.env.CHROME || `${process.env.HOME}/.cache/ms-playwright/chromium-1255/chrome-linux64/chrome`;

const { spawn } = await import('node:child_process');
const proc = spawn(chrome, [
  '--headless=new', '--no-sandbox', '--disable-gpu', '--no-proxy-server',
  '--remote-debugging-port=9223', '--user-data-dir=/tmp/cdp-profile-' + Date.now(),
  'about:blank',
], { stdio: 'ignore' });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let targets;
for (let i = 0; i < 40; i++) {
  try { targets = await (await fetch('http://127.0.0.1:9223/json')).json(); break; }
  catch { await sleep(250); }
}
if (!targets) { console.log('CDP: could not reach chrome'); proc.kill(); process.exit(1); }
const page = targets.find((t) => t.type === 'page');
const ws = new WebSocket(page.webSocketDebuggerUrl);
await new Promise((r) => { ws.onopen = r; });
let id = 0;
const send = (method, params = {}) => new Promise((resolve) => {
  const mid = ++id;
  const h = (ev) => { const d = JSON.parse(ev.data); if (d.id === mid) { ws.removeEventListener('message', h); resolve(d.result); } };
  ws.addEventListener('message', h);
  ws.send(JSON.stringify({ id: mid, method, params }));
});
const logs = [];
ws.addEventListener('message', (ev) => {
  const d = JSON.parse(ev.data);
  if (d.method === 'Runtime.consoleAPICalled') {
    logs.push(`CONSOLE ${d.params.type}: ` + d.params.args.map((a) => a.value ?? a.description ?? JSON.stringify(a)).join(' '));
  } else if (d.method === 'Runtime.exceptionThrown') {
    logs.push(`EXCEPTION: ${d.params.exceptionDetails.text} ${d.params.exceptionDetails.exception?.description ?? ''} ${d.params.exceptionDetails.stackTrace?.callFrames?.map((f) => `${f.url}:${f.lineNumber}`).join(' | ') ?? ''}`);
  } else if (d.method === 'Network.loadingFailed') {
    logs.push(`NETFAIL: ${d.params.errorText}`);
  } else if (d.method === 'Network.responseReceived' && d.params.response.status >= 400) {
    logs.push(`HTTP ${d.params.response.status}: ${d.params.response.url}`);
  }
});
await send('Runtime.enable');
await send('Network.enable');
await send('Page.enable');
await send('Page.navigate', { url });
await sleep(waitMs);
const dom = await send('Runtime.evaluate', { expression: 'document.documentElement.outerHTML', returnByValue: true });
const fs = await import('node:fs');
fs.writeFileSync('/tmp/cdp-dom.html', dom.result?.value ?? '');
console.log(logs.join('\n') || '(no console/exception/network messages)');
proc.kill('SIGKILL');
process.exit(0);
