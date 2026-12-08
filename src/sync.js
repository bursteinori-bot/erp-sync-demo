import { readiness } from './readiness.js';

/**
 * One sync pass: read orders changed since the last sync and upsert them into the store.
 * Read-only toward the ERP. Returns the doc numbers that changed.
 */
export async function syncOnce(erp, store, now = () => new Date().toISOString()) {
  const state = store.state;
  const startedAt = now();
  const rows = await erp.listOrders({ since: state.lastSync });
  const changed = [];
  for (const row of rows) {
    const prev = state.orders[row.docNum];
    if (prev && prev.updatedAt === row.updatedAt) continue;
    state.orders[row.docNum] = { ...row, ...readiness(row) };
    changed.push(row.docNum);
  }
  state.lastSync = startedAt;
  await store.save();
  return changed;
}

/** Run syncOnce every `minutes` minutes. Returns a function that stops it. */
export function startSync(erp, store, { minutes = 5, onSync = () => {} } = {}) {
  let running = false;
  const run = async () => {
    if (running) return; // never overlap two passes
    running = true;
    try { onSync(await syncOnce(erp, store)); } finally { running = false; }
  };
  run();
  const timer = setInterval(run, minutes * 60_000);
  return () => clearInterval(timer);
}
