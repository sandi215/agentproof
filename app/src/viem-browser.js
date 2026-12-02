/**
 * Browser-only viem entry point.
 *
 * Why this file exists: `viem`'s package index (`_esm/index.js`) re-exports
 * the whole library, including node-only modules (`node:net`, `c-kzg`,
 * test-client IPC). A browser import map pointing bare `viem` at that index
 * fails to load. The app only needs a handful of viem functions, so the
 * import map points `viem` at THIS file, which re-exports exactly those
 * functions from their viem submodules (relative paths, no bare specifiers
 * beyond what those submodules themselves need).
 *
 * Node code (scripts/demo-e2e.mjs) imports 'viem' directly and never uses
 * this file. The exported names here mirror the ones app/src/contract.js
 * imports from 'viem', so contract.js works unchanged in both runtimes.
 */
export { createPublicClient } from '../node_modules/viem/_esm/clients/createPublicClient.js';
export { createWalletClient } from '../node_modules/viem/_esm/clients/createWalletClient.js';
export { custom } from '../node_modules/viem/_esm/clients/transports/custom.js';
export { http } from '../node_modules/viem/_esm/clients/transports/http.js';
export { defineChain } from '../node_modules/viem/_esm/utils/chain/defineChain.js';
