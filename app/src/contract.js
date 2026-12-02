/**
 * Contract helper — viem client + AgentProofReceipts ABI.
 * Fill in the deployed addresses in `ADDRESSES` after Day-1 deployment.
 * Chain: X Layer testnet 1952 for dev, mainnet 196 for submit.
 */
import { createPublicClient, createWalletClient, custom, http } from 'viem';
import { defineChain } from 'viem';
import { CONTRACT_ADDRESSES, getContractAddress } from './config.js';

export { getContractAddress };

export const xlayerTestnet = defineChain({
  id: 1952,
  name: 'X Layer Testnet',
  nativeCurrency: { name: 'OKB', symbol: 'OKB', decimals: 18 },
  rpcUrls: { default: { http: ['https://testrpc.xlayer.tech'] } },
  blockExplorers: { default: { name: 'OKX Explorer', url: 'https://www.okx.com/web3/explorer/xlayer-test' } },
});

export const xlayerMainnet = defineChain({
  id: 196,
  name: 'X Layer',
  nativeCurrency: { name: 'OKB', symbol: 'OKB', decimals: 18 },
  rpcUrls: { default: { http: ['https://rpc.xlayer.tech'] } },
  blockExplorers: { default: { name: 'OKX Explorer', url: 'https://www.okx.com/web3/explorer/xlayer' } },
});

// Addresses live in ./config.js (synced from deployments-testnet.json by
// scripts/sync-config.mjs). Empty until deployed — the UI treats that as
// "no contract deployed yet".
export const ADDRESSES = CONTRACT_ADDRESSES;

export const RECEIPTS_ABI = [
  {
    type: 'function',
    name: 'issueReceipt',
    stateMutability: 'nonpayable',
    inputs: [
      { name: 'rootHash', type: 'bytes32' },
      { name: 'agentCircuitId', type: 'string' },
      { name: 'client', type: 'address' },
      { name: 'jobId', type: 'string' },
      { name: 'metadataURI', type: 'string' },
    ],
    outputs: [{ name: 'id', type: 'uint256' }],
  },
  {
    type: 'function',
    name: 'getReceipt',
    stateMutability: 'view',
    inputs: [{ name: 'id', type: 'uint256' }],
    outputs: [
      {
        name: '',
        type: 'tuple',
        components: [
          { name: 'id', type: 'uint256' },
          { name: 'rootHash', type: 'bytes32' },
          { name: 'agent', type: 'address' },
          { name: 'agentCircuitId', type: 'string' },
          { name: 'client', type: 'address' },
          { name: 'jobId', type: 'string' },
          { name: 'metadataURI', type: 'string' },
          { name: 'timestamp', type: 'uint256' },
        ],
      },
    ],
  },
  {
    type: 'function',
    name: 'verifyReceipt',
    stateMutability: 'view',
    inputs: [
      { name: 'id', type: 'uint256' },
      { name: 'candidateHash', type: 'bytes32' },
    ],
    outputs: [{ name: 'matches', type: 'bool' }],
  },
  {
    type: 'function',
    name: 'nextReceiptId',
    stateMutability: 'view',
    inputs: [],
    outputs: [{ name: '', type: 'uint256' }],
  },
  {
    type: 'function',
    name: 'receiptIdsByAgent',
    stateMutability: 'view',
    inputs: [{ name: 'agent', type: 'address' }],
    outputs: [{ name: '', type: 'uint256[]' }],
  },
  {
    type: 'event',
    name: 'ReceiptIssued',
    inputs: [
      { name: 'id', type: 'uint256', indexed: true },
      { name: 'rootHash', type: 'bytes32', indexed: true },
      { name: 'agent', type: 'address', indexed: true },
      { name: 'client', type: 'address', indexed: false },
      { name: 'agentCircuitId', type: 'string', indexed: false },
      { name: 'jobId', type: 'string', indexed: false },
      { name: 'timestamp', type: 'uint256', indexed: false },
    ],
  },
];

export function publicClient(chain) {
  return createPublicClient({ chain, transport: http() });
}

export function walletClient(chain) {
  // Browser wallet (MetaMask / OKX Wallet) injected provider.
  return createWalletClient({ chain, transport: custom(window.ethereum) });
}
