import http from 'node:http';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { createErp } from './erp-mock.js';
import { createErpB } from './erp-mock-b.js';
import { createErpC } from './erp-mock-c.js';
import { adaptB, adaptC } from './adapters.js';
import { createStore } from './store.js';
import { startSync } from './sync.js';
import { createRequestHandler } from './http.js';

const root = fileURLToPath(new URL('..', import.meta.url));
const PORT = Number(process.env.PORT || 8080);
const MINUTES = Number(process.env.SYNC_MINUTES || 5);
const DEMO_TICK_SECONDS = Number(process.env.DEMO_TICK_SECONDS || 20);
const DATA_DIR = process.env.DATA_DIR || path.join(root, 'data');

// ERP=b or ERP=c runs the same sync against another fake ERP, through its adapter.
const erpName = process.env.ERP === 'b' ? 'b' : process.env.ERP === 'c' ? 'c' : 'a';
const erp = erpName === 'b'
  ? adaptB(createErpB())
  : erpName === 'c' ? adaptC(createErpC()) : createErp();
const store = createStore(path.join(DATA_DIR, `store-${erpName}.json`));
await store.load();
const syncMetrics = { runs: 0, changedOrders: 0 };

startSync(erp, store, {
  minutes: MINUTES,
  onSync: (changed) => {
    syncMetrics.runs += 1;
    syncMetrics.changedOrders += changed.length;
    console.log(`[sync] ${new Date().toISOString()} ${changed.length} order(s) updated`);
  },
});
// Demo only: someone "works in the ERP" every few seconds.
setInterval(() => erp.tick(), DEMO_TICK_SECONDS * 1000);

const server = http.createServer(createRequestHandler({
  root,
  store,
  minutes: MINUTES,
  erpName,
  syncMetrics,
}));

server.listen(PORT, () => console.log(`One screen at http://localhost:${PORT} (sync every ${MINUTES} min)`));
