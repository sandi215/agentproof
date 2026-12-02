// AgentProof E2E on X Layer TESTNET (chain 1952) — REAL chain, REAL contract.
//
//   file -> local-demo TapeRelay adapter -> issueReceipt on the deployed
//   testnet contract -> getReceipt + verifyReceipt -> downloadAndVerify
//   -> tamper check -> ReceiptIssued event.
//
// The live TapeRelay network is still gated on a mainnet circuit (not
// today's task), so the upload leg uses the same local-demo relay as the
// Day-1 headless demo; everything on-chain is real testnet.
//
// The deployer key is read from ~/workspace/testnet/agent-wallet.json
// (mode 600) into memory only — NEVER printed or logged.
//
// Usage: node scripts/e2e-testnet.mjs   (from app/)
//   or: npm run e2e-testnet            (from app/)
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import os from 'node:os';
import path from 'node:path';
import {
  createPublicClient,
  createWalletClient,
  http,
} from 'viem';
import { privateKeyToAccount } from 'viem/accounts';
import { RECEIPTS_ABI, xlayerTestnet } from '../src/contract.js';
import { getContractAddress } from '../src/config.js';
import { createLocalDemo, computeRootHash, toBytes32 } from '../src/localDemo.js';

const RPC_URL = 'https://testrpc.xlayer.tech';
const CONTRACT = getContractAddress('testnet');
if (!/^0x[0-9a-fA-F]{40}$/.test(CONTRACT)) {
  console.error('FAIL  no testnet contract address in config.js — run npm run sync-config first');
  process.exit(1);
}

let pass = 0;
let fail = 0;
const ok = (name, cond, extra = '') => {
  console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${extra ? ' — ' + extra : ''}`);
  cond ? pass++ : fail++;
};

try {
  // Deployer key (memory only, never printed).
  const keystore = JSON.parse(
    await readFile(path.join(os.homedir(), 'workspace', 'testnet', 'agent-wallet.json'), 'utf8')
  );
  const pk = keystore.data[0].private_key;
  const account = privateKeyToAccount(pk);
  console.log(`deployer: ${account.address}`);
  console.log(`contract: ${CONTRACT} (testnet 1952)`);

  const pc = createPublicClient({ chain: xlayerTestnet, transport: http(RPC_URL) });
  const wc = createWalletClient({ chain: xlayerTestnet, transport: http(RPC_URL), account });

  // 1. Deliverable -> local-demo TapeRelay upload (real adapter, fake relay).
  const deliverable = new TextEncoder().encode(
    'AgentProof TESTNET demo deliverable — audit report #001\nAgent: circuit 1.2.0 | Job: testnet-demo-001\nFinding: none. All checks passed.\n'.repeat(20)
  );
  const demo = createLocalDemo();
  const up = await demo.upload(deliverable, 'audit-testnet-001.txt');
  ok('local-demo upload returns rootHash', up.rootHash === toBytes32(await computeRootHash(deliverable)), `rootHash=${up.rootHash}`);
  ok('local-demo upload manifest link', up.shareLink.startsWith('https://relay1.taperelay.com:4246/v1/objects/'), up.shareLink);

  // 2. Issue a receipt on the TESTNET contract.
  const issueHash = await wc.writeContract({
    address: CONTRACT,
    abi: RECEIPTS_ABI,
    functionName: 'issueReceipt',
    args: [up.rootHash, '1.2.0', '0x0000000000000000000000000000000000000000', 'testnet-demo-001', up.shareLink],
  });
  const issueRcpt = await pc.waitForTransactionReceipt({ hash: issueHash });
  ok('issueReceipt tx confirmed on testnet', issueRcpt.status === 'success', `tx=${issueHash} block=${issueRcpt.blockNumber}`);
  // NOTE: testrpc.xlayer.tech is load-balanced across lagging nodes — a
  // fresh nextReceiptId read can return a stale value. Derive the receipt
  // id from the tx receipt's own ReceiptIssued log instead (deterministic).
  const issuedLog = issueRcpt.logs.find(
    (l) => l.address.toLowerCase() === CONTRACT.toLowerCase() && l.topics.length >= 2
  );
  const receiptId = issuedLog ? BigInt(issuedLog.topics[1]) : (await pc.readContract({ address: CONTRACT, abi: RECEIPTS_ABI, functionName: 'nextReceiptId' })) - 1n;
  console.log(`\nReceipt ID: ${receiptId}\nTx hash: ${issueHash}\nContract: ${CONTRACT}`);

  // Poll getReceipt until the answering node has our receipt (lag tolerance).
  let r = null;
  for (let i = 0; i < 10; i++) {
    try {
      const cand = await pc.readContract({ address: CONTRACT, abi: RECEIPTS_ABI, functionName: 'getReceipt', args: [receiptId] });
      if (cand.rootHash === up.rootHash) { r = cand; break; }
    } catch { /* receipt not visible on this node yet */ }
    await new Promise((res) => setTimeout(res, 3000));
  }
  ok('getReceipt visible on RPC (lag-tolerant poll)', r !== null);
  if (!r) throw new Error('getReceipt never returned our receipt within the poll window');
  ok('getReceipt rootHash matches upload', r.rootHash === up.rootHash, `on-chain=${r.rootHash}`);
  ok('getReceipt circuit/job match', r.agentCircuitId === '1.2.0' && r.jobId === 'testnet-demo-001');
  ok('getReceipt agent is deployer', r.agent.toLowerCase() === account.address.toLowerCase());
  const chainMatch = await pc.readContract({
    address: CONTRACT, abi: RECEIPTS_ABI, functionName: 'verifyReceipt', args: [receiptId, up.rootHash],
  });
  ok('on-chain verifyReceipt(rootHash) = true', chainMatch === true);

  const ver = await demo.verify(up.shareLink, r.rootHash);
  ok('downloadAndVerify matches=true', ver.matches === true && ver.bytes.length === deliverable.length, `actualRootHash=${ver.actualRootHash}`);

  // 4. Tamper: 1 byte changed -> both verifications fail.
  const tampered = Uint8Array.from(deliverable);
  tampered[10] ^= 0x01;
  const tamperedRoot = toBytes32(await computeRootHash(tampered));
  const chainTampered = await pc.readContract({
    address: CONTRACT, abi: RECEIPTS_ABI, functionName: 'verifyReceipt', args: [receiptId, tamperedRoot],
  });
  ok('on-chain verifyReceipt(tampered) = false', chainTampered === false);
  const verTampered = await demo.verify(up.shareLink, tamperedRoot);
  ok('downloadAndVerify vs tampered rootHash -> matches=false', verTampered.matches === false);

  // 5. Browse: ReceiptIssued event is readable via getLogs.
  // NOTE: the testnet RPC caps eth_getLogs at a 100-block range AND
  // rejects ranges past a lagging node's tip ("block is out of range"),
  // so query exactly the issue block and retry until the node catches up.
  let logs = [];
  for (let i = 0; i < 10; i++) {
    try {
      logs = await pc.getLogs({
        address: CONTRACT,
        event: RECEIPTS_ABI.find((x) => x.type === 'event'),
        fromBlock: issueRcpt.blockNumber,
        toBlock: issueRcpt.blockNumber,
      });
      break;
    } catch { await new Promise((res) => setTimeout(res, 3000)); }
  }
  ok('getLogs finds ReceiptIssued event', logs.length >= 1 && logs.some((l) => l.args.id === receiptId), `events=${logs.length}`);

  // Persist the testnet receipt for the Day-3 demo + submission.
  const out = {
    network: 'X Layer Testnet',
    chainId: 1952,
    contract: CONTRACT,
    receiptId: receiptId.toString(),
    issueTxHash: issueHash,
    issueBlock: issueRcpt.blockNumber.toString(),
    rootHash: up.rootHash,
    jobId: 'testnet-demo-001',
    agentCircuitId: '1.2.0',
    shareLink: up.shareLink,
    explorerTx: `https://www.okx.com/web3/explorer/xlayer-test/tx/${issueHash}`,
    explorerContract: `https://www.okx.com/web3/explorer/xlayer-test/address/${CONTRACT}`,
    checkedAt: new Date().toISOString(),
  };
  await import('node:fs/promises').then((fs) =>
    fs.writeFile(
      path.join(path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..'), 'contracts', 'testnet-receipt-001.json'),
      JSON.stringify(out, null, 2)
    )
  );
  console.log('\nreceipt saved: contracts/testnet-receipt-001.json');
} catch (e) {
  console.error('ERROR', e);
  fail++;
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
