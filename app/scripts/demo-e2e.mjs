// AgentProof demo end-to-end — headless, LOCAL ONLY.
//
//   file -> TapeRelay adapter (LOCAL-DEMO fake relay) -> deploy
//   AgentProofReceipts to a local anvil chain -> issueReceipt ->
//   getReceipt + verifyReceipt -> downloadAndVerify -> tamper check.
//
// Nothing here touches a real chain: anvil is spawned on 127.0.0.1:8545
// and killed at the end, the deployer is anvil's default account #0, and
// no OKB / testnet / mainnet is involved. No wallet, no signing by a user.
//
// Usage: node scripts/demo-e2e.mjs   (from app/)
//   or: node ../scripts/demo-e2e.mjs (same script, via the root wrapper)
import { spawn } from 'node:child_process';
import { readFile, access } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import os from 'node:os';
import path from 'node:path';
import {
  createPublicClient,
  createWalletClient,
  http,
  defineChain,
} from 'viem';
import { privateKeyToAccount } from 'viem/accounts';
import { RECEIPTS_ABI } from '../src/contract.js';
import { createLocalDemo, computeRootHash, toBytes32 } from '../src/localDemo.js';

const ANVIL_PORT = 8545;
const ANVIL_URL = `http://127.0.0.1:${ANVIL_PORT}`;
const ANVIL_KEY = '0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80'; // anvil account #0 (well-known test key, local only)
const appDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

const anvilChain = defineChain({
  id: 31337,
  name: 'Anvil Local',
  nativeCurrency: { name: 'Ether', symbol: 'ETH', decimals: 18 },
  rpcUrls: { default: { http: [ANVIL_URL] } },
});

let pass = 0;
let fail = 0;
const ok = (name, cond, extra = '') => {
  console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${extra ? ' — ' + extra : ''}`);
  cond ? pass++ : fail++;
};

let anvil = null;
async function anvilBin() {
  const foundryBin = path.join(os.homedir(), '.foundry', 'bin', 'anvil');
  try { await access(foundryBin); return foundryBin; } catch { return 'anvil'; } // fall back to PATH
}
function startAnvil() {
  return new Promise(async (resolve, reject) => {
    const bin = await anvilBin();
    anvil = spawn(bin, ['--port', String(ANVIL_PORT), '--host', '127.0.0.1'], { stdio: 'ignore' });
    anvil.on('error', reject);
    const deadline = Date.now() + 20000;
    const poll = async () => {
      try {
        const res = await fetch(ANVIL_URL, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'eth_chainId', params: [] }),
        });
        const j = await res.json();
        if (j.result === '0x7a69') return resolve();
      } catch { /* not up yet */ }
      if (Date.now() > deadline) return reject(new Error('anvil did not start in 20s'));
      setTimeout(poll, 250);
    };
    poll();
  });
}

try {
  await startAnvil();
  console.log('anvil up on 127.0.0.1:8545 (local only)');

  const account = privateKeyToAccount(ANVIL_KEY);
  const pc = createPublicClient({ chain: anvilChain, transport: http() });
  const wc = createWalletClient({ chain: anvilChain, transport: http(), account });

  // 1. Deliverable -> local-demo TapeRelay upload (real adapter, fake relay).
  const deliverable = new TextEncoder().encode(
    'AgentProof demo deliverable — audit report #001\nAgent: circuit 1.2.0 | Job: demo-001\nFinding: none. All checks passed.\n'.repeat(20)
  );
  const demo = createLocalDemo();
  const up = await demo.upload(deliverable, 'audit-demo-001.txt');
  ok('local-demo upload returns rootHash', up.rootHash === toBytes32(await computeRootHash(deliverable)), `rootHash=${up.rootHash}`);
  ok('local-demo upload manifest link', up.shareLink.startsWith('https://relay1.taperelay.com:4246/v1/objects/'), up.shareLink);

  // 2. Deploy AgentProofReceipts to anvil.
  const artifact = JSON.parse(
    await readFile(path.join(appDir, '..', 'contracts', 'out', 'AgentProofReceipts.sol', 'AgentProofReceipts.json'), 'utf8')
  );
  const deployHash = await wc.deployContract({ abi: RECEIPTS_ABI, bytecode: artifact.bytecode.object });
  const deployRcpt = await pc.waitForTransactionReceipt({ hash: deployHash });
  const contractAddress = deployRcpt.contractAddress;
  ok('contract deployed to anvil', !!contractAddress && deployRcpt.status === 'success', contractAddress);

  // 3. Issue a receipt on-chain.
  const issueHash = await wc.writeContract({
    address: contractAddress,
    abi: RECEIPTS_ABI,
    functionName: 'issueReceipt',
    args: [up.rootHash, '1.2.0', '0x0000000000000000000000000000000000000000', 'demo-001', up.shareLink],
  });
  const issueRcpt = await pc.waitForTransactionReceipt({ hash: issueHash });
  ok('issueReceipt tx confirmed', issueRcpt.status === 'success', `tx=${issueHash}`);
  const nextId = await pc.readContract({ address: contractAddress, abi: RECEIPTS_ABI, functionName: 'nextReceiptId' });
  const receiptId = nextId - 1n;
  console.log(`\nReceipt ID: ${receiptId}\nTx hash: ${issueHash}\nContract: ${contractAddress}`);

  // 4. Read back + verify on-chain and via the adapter.
  const r = await pc.readContract({ address: contractAddress, abi: RECEIPTS_ABI, functionName: 'getReceipt', args: [receiptId] });
  ok('getReceipt rootHash matches upload', r.rootHash === up.rootHash, `on-chain=${r.rootHash}`);
  ok('getReceipt circuit/job match', r.agentCircuitId === '1.2.0' && r.jobId === 'demo-001');
  const chainMatch = await pc.readContract({
    address: contractAddress, abi: RECEIPTS_ABI, functionName: 'verifyReceipt', args: [receiptId, up.rootHash],
  });
  ok('on-chain verifyReceipt(rootHash) = true', chainMatch === true);

  const ver = await demo.verify(up.shareLink, r.rootHash);
  ok('downloadAndVerify matches=true', ver.matches === true && ver.bytes.length === deliverable.length, `actualRootHash=${ver.actualRootHash}`);

  // 5. Tamper: 1 byte changed -> both verifications fail.
  const tampered = Uint8Array.from(deliverable);
  tampered[10] ^= 0x01;
  const tamperedRoot = toBytes32(await computeRootHash(tampered));
  const chainTampered = await pc.readContract({
    address: contractAddress, abi: RECEIPTS_ABI, functionName: 'verifyReceipt', args: [receiptId, tamperedRoot],
  });
  ok('on-chain verifyReceipt(tampered) = false', chainTampered === false);
  const verTampered = await demo.verify(up.shareLink, tamperedRoot);
  ok('downloadAndVerify vs tampered rootHash -> matches=false', verTampered.matches === false);

  // 6. Browse: ReceiptIssued event is readable via getLogs, newest first.
  const logs = await pc.getLogs({ address: contractAddress, event: RECEIPTS_ABI.find((x) => x.type === 'event'), fromBlock: 0n });
  ok('getLogs finds 1 ReceiptIssued event', logs.length === 1 && logs[0].args.id === receiptId, `events=${logs.length}`);
} catch (e) {
  console.error('ERROR', e);
  fail++;
} finally {
  if (anvil) anvil.kill('SIGTERM');
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
