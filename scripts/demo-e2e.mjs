// Thin wrapper: the real demo lives in app/scripts/demo-e2e.mjs so that
// bare imports ('viem', '@taperelay/client') resolve from app/node_modules.
// Run from the project root: node scripts/demo-e2e.mjs
await import('../app/scripts/demo-e2e.mjs');
