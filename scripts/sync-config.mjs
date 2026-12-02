// Sync deployed contract addresses into app/src/config.js.
//
// Reads ../contracts/deployments-testnet.json (field `contract`; null while
// the contract is not deployed yet) and, when present,
// ../contracts/deployments-mainnet.json. Writes the addresses into the
// CONTRACT_ADDRESSES object in app/src/config.js, preserving the rest of
// that file. Safe to run when nothing is deployed yet — it leaves the
// placeholders empty and exits 0 with a clear message.
//
// Usage: node scripts/sync-config.mjs   (from app/)
import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const configPath = path.join(rootDir, 'app', 'src', 'config.js');

const isAddress = (v) => typeof v === 'string' && /^0x[0-9a-fA-F]{40}$/.test(v);

async function readDeployment(file) {
  try {
    const data = JSON.parse(await readFile(path.join(rootDir, 'contracts', file), 'utf8'));
    const addr = data.contract ?? data.address ?? null;
    return { addr: isAddress(addr) ? addr : null, raw: addr, status: data.status ?? null };
  } catch (e) {
    if (e.code === 'ENOENT') return { addr: null, raw: null, status: 'file-missing' };
    throw e;
  }
}

const testnet = await readDeployment('deployments-testnet.json');
const mainnet = await readDeployment('deployments-mainnet.json');

let src = await readFile(configPath, 'utf8');
const replace = (srcText, network, addr) =>
  srcText.replace(
    new RegExp(`(${network}:\\s*')[^']*(')`),
    `$1${addr}$2`
  );

src = replace(src, 'testnet', testnet.addr ?? '');
src = replace(src, 'mainnet', mainnet.addr ?? '');
await writeFile(configPath, src);

console.log(`testnet: ${testnet.addr ?? `(none — ${testnet.status ?? 'not deployed yet'}; placeholder left empty)`}`);
console.log(`mainnet: ${mainnet.addr ?? `(none — ${mainnet.status ?? 'not deployed yet'}; placeholder left empty)`}`);
console.log(`config updated: ${configPath}`);
