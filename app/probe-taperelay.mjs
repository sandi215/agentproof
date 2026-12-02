// Probe 1 (read-only, no wallet, no signing, no payment):
// - relay1 /v1/info (unsigned) -> pricing / quota / servers
// - X Layer mainnet read-only eth_call: starter circuit fees
//   (TAPEOUT_FEE on the official CPU + FEE on the container opener)
import { createClient, pricingView, selectorOf } from '@taperelay/client';

const client = createClient();
try {
  const info = await client.info('relay1.taperelay.com:4246');
  console.log('INFO relay1:', JSON.stringify(info, null, 2));
  console.log('PRICING:', JSON.stringify(pricingView(info.pricing)));
} catch (e) {
  console.log('INFO relay1 FAILED:', e.code, e.message, 'status=', e.status);
}

// --- starter fees via raw eth_call (read-only) ---
const RPC = 'https://rpc.xlayer.tech';
async function ethCall(to, data) {
  const r = await fetch(RPC, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'eth_call', params: [{ to, data }, 'latest'] }),
  });
  const j = await r.json();
  if (j.error) throw new Error(JSON.stringify(j.error));
  return j.result;
}
const CPU = '0x69f663931209096037474d7c20402232e5c762ca';
const OPENER = '0x536add8f30f03b69f6fbf29d425a816a0dc50106';
try {
  const tf = await ethCall(CPU, selectorOf('TAPEOUT_FEE()'));
  const of = await ethCall(OPENER, selectorOf('FEE()'));
  const tapeoutFee = BigInt(tf);
  const openFee = BigInt(of);
  console.log('TAPEOUT_FEE wei:', tapeoutFee.toString());
  console.log('OPEN FEE wei:', openFee.toString());
  console.log('TOTAL wei:', (tapeoutFee + openFee).toString());
  console.log('TOTAL OKB:', Number(tapeoutFee + openFee) / 1e18);
} catch (e) {
  console.log('FEE READ FAILED:', e.message);
}

// --- unauthenticated claim probe (no bytes stored, proves the auth gate) ---
try {
  const r = await client.claim('relay1.taperelay.com:4246', undefined, ['00'.repeat(32)]);
  console.log('UNAUTH CLAIM unexpectedly OK:', JSON.stringify(r));
} catch (e) {
  console.log('UNAUTH CLAIM rejected as expected:', e.code, 'status=', e.status);
}
