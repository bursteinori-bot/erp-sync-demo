import { promises as fs } from 'node:fs';
import { prepareOrders, summarize } from './orders.js';
import { toCsv } from './csv.js';
import { getSyncHealth } from './health.js';

/** Create the HTTP handler for orders and the dashboard. */
export function createRequestHandler({ root, store, minutes, erpName, now = () => new Date() }) {
  return async (req, res) => {
    if (req.url === '/api/health') {
      const health = getSyncHealth(store.state.lastSync, minutes, now());
      res.writeHead(health.ok ? 200 : 503, { 'content-type': 'application/json' });
      return res.end(JSON.stringify(health));
    }
    if (req.url === '/api/orders' || req.url === '/api/orders.csv') {
      const currentTime = now();
      const orders = prepareOrders(Object.values(store.state.orders), currentTime);
      if (req.url === '/api/orders.csv') {
        res.writeHead(200, {
          'content-type': 'text/csv; charset=utf-8',
          'content-disposition': 'attachment; filename="orders.csv"',
        });
        return res.end(toCsv(orders));
      }
      res.writeHead(200, { 'content-type': 'application/json' });
      return res.end(JSON.stringify({
        lastSync: store.state.lastSync,
        intervalMinutes: minutes,
        now: currentTime.toISOString(),
        health: getSyncHealth(store.state.lastSync, minutes, currentTime),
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
  };
}
