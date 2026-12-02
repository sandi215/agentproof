/**
 * AgentProof config — deployed contract addresses + chain settings.
 *
 * Addresses are filled in by `scripts/sync-config.mjs` from
 * `../contracts/deployments-testnet.json` (and the mainnet equivalent when
 * it exists). Until the contract is deployed both stay EMPTY — the UI
 * treats that as "no contract deployed yet" and never pretends otherwise.
 * Do NOT hand-edit an address here; run the sync script so the value is
 * always traceable to a deployment file.
 *
 * Works in Node and in the browser (no Node-only APIs).
 */

export const CONTRACT_ADDRESSES = {
  /** X Layer testnet (chain 1952). Empty until deployed. */
  testnet: '0x47800f60e6b135813Ff3fa68fe3cD3AF50C6264f',
  /** X Layer mainnet (chain 196). Empty until deployed. */
  mainnet: '',
};

export const CHAIN_IDS = { testnet: 1952, mainnet: 196 };

/**
 * Block the contract was deployed at (from contracts/deployments-*.json).
 * Browse walks getLogs backwards from latest down to this block so receipts
 * issued days ago are still found. 0 = not deployed / unknown (walk from 0).
 */
export const DEPLOY_BLOCKS = { testnet: 47715631, mainnet: 0 };

export const EXPLORERS = {
  testnet: 'https://www.okx.com/web3/explorer/xlayer-test',
  mainnet: 'https://www.okx.com/web3/explorer/xlayer',
};

export const RPC_URLS = {
  testnet: 'https://testrpc.xlayer.tech',
  mainnet: 'https://rpc.xlayer.tech',
};

/** 'testnet' | 'mainnet' -> deployed address or '' when not deployed. */
export function getContractAddress(network) {
  return CONTRACT_ADDRESSES[network] ?? '';
}

/** Explorer URL for a transaction hash on the given network. */
export function explorerTxUrl(network, txHash) {
  return `${EXPLORERS[network]}/tx/${txHash}`;
}

/** Explorer URL for an address on the given network. */
export function explorerAddressUrl(network, address) {
  return `${EXPLORERS[network]}/address/${address}`;
}
