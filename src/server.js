import http from 'node:http';
import { promises as fs } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { createErp } from './erp-mock.js';
import { createErpB } from './erp-mock-b.js';
import { createErpC } from './erp-mock-c.js';
import { adaptB, adaptC } from './adapters.js';
import { createStore } from './store.js';
import { startSync } from './sync.js';
import { prepareOrders, summarize } from './orders.js';

const root = fileURLToPath(new URL('..', import.meta.url));
const PORT = Number(process.env.PORT || 8080);
const MINUTES = Number(process.env.SYNC_MINUTES || 5);
const DEMO_TICK_SECONDS = Number(process.env.DEMO_TICK_SECONDS || 20);

// ERP=b or ERP=c runs the same sync against another fake ERP, through its adapter.
const erpName = process.env.ERP === 'b' ? 'b' : process.env.ERP === 'c' ? 'c' : 'a';
const erp = erpName === 'b'
  ? adaptB(createErpB())
  : erpName === 'c' ? adaptC(createErpC()) : createErp();
const store = createStore(`${root}data/store-${erpName}.json`);
await store.load();

startSync(erp, store, {
  minutes: MINUTES,
  onSync: (changed) => console.log(`[sync] ${new Date().toISOString()} ${changed.length} order(s) updated`),
});
// Demo only: someone "works in the ERP" every few seconds.
setInterval(() => erp.tick(), DEMO_TICK_SECONDS * 1000);

const server = http.createServer(async (req, res) => {
  if (req.url === '/api/orders') {
    const now = new Date();
    const orders = prepareOrders(Object.values(store.state.orders), now);
    res.writeHead(200, { 'content-type': 'application/json' });
    return res.end(JSON.stringify({
      lastSync: store.state.lastSync,
      intervalMinutes: MINUTES,
      now: now.toISOString(),
      orders,
      summary: summarize(orders),
      erp: erpName,
    }));
  }
  if (req.url === '/' || req.url === '/index.html') {
    res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
    return res.end(await fs.readFile(`${root}public/index.html`));
  }
  res.writeHead(404).end('Not found');
});

server.listen(PORT, () => console.log(`One screen at http://localhost:${PORT} (sync every ${MINUTES} min)`));
