import { readiness, GATE } from './readiness.js';

const HISTORY_LIMIT = 10;
const SYNC_OVERLAP_MS = 5_000;

/** Log a failed sync to stderr. */
function logSyncError(error) {
  console.error('[sync] Sync failed:', error);
}

/** Which readiness checks changed between two versions of an order. */
export function gateChanges(prev, next) {
  return GATE
    .filter(([key]) => Boolean(prev[key]) !== Boolean(next[key]))
    .map(([key, label]) => ({ field: key, label, ready: Boolean(next[key]) }));
}

/**
 * One sync pass: read orders changed since the last sync and upsert them into the store.
 * Read-only toward the ERP. Returns the doc numbers that changed.
 */
export async function syncOnce(erp, store, now = () => new Date().toISOString()) {
  const state = store.state;
  const startedAt = now();
  const since = state.lastSync
    ? new Date(Date.parse(state.lastSync) - SYNC_OVERLAP_MS).toISOString()
    : state.lastSync;
  const rows = await erp.listOrders({ since });
  const changed = [];
  for (const row of rows) {
    const prev = state.orders[row.docNum];
    if (prev && prev.updatedAt === row.updatedAt) continue;
    const history = prev?.history ?? [];
    const changes = prev ? gateChanges(prev, row) : [];
    if (changes.length) history.unshift({ at: row.updatedAt, changes });
    state.orders[row.docNum] = { ...row, ...readiness(row), history: history.slice(0, HISTORY_LIMIT) };
    changed.push(row.docNum);
  }
  state.lastSync = startedAt;
  await store.save();
  return changed;
}

/** Run syncOnce every `minutes` minutes. Returns a function that stops it. */
export function startSync(erp, store, {
  minutes = 5,
  onSync = () => {},
  onError = logSyncError,
} = {}) {
  let running = false;
  const run = async () => {
    if (running) return; // never overlap two passes
    running = true;
    try {
      onSync(await syncOnce(erp, store));
    } catch (error) {
      onError(error);
    } finally {
      running = false;
    }
  };
  run();
  const timer = setInterval(run, minutes * 60_000);
  return () => clearInterval(timer);
}
