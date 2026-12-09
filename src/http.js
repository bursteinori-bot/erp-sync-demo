import { promises as fs } from 'node:fs';
import { filterOrders, prepareOrders, searchOrders, summarize } from './orders.js';
import { toCsv } from './csv.js';
import { getSyncHealth } from './health.js';

/** Build a safe CSV download filename for one customer. */
export function customerCsvFilename(customer) {
  if (!customer) return 'orders.csv';
  const slug = String(customer).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  return slug ? `orders-${slug}.csv` : 'orders-customer.csv';
}

/** Create the HTTP handler for orders and the dashboard. */
export function createRequestHandler({ root, store, minutes, erpName, now = () => new Date() }) {
  return async (req, res) => {
    const requestUrl = new URL(req.url, 'http://localhost');
    if (requestUrl.pathname === '/api/health') {
      const health = getSyncHealth(store.state.lastSync, minutes, now());
      res.writeHead(health.ok ? 200 : 503, { 'content-type': 'application/json' });
      return res.end(JSON.stringify(health));
    }
    if (requestUrl.pathname === '/api/orders' || requestUrl.pathname === '/api/orders.csv') {
      const currentTime = now();
      const allOrders = prepareOrders(Object.values(store.state.orders), currentTime);
      const customers = [...new Set(allOrders.map(({ customer }) => customer))].sort();
      const customer = requestUrl.searchParams.get('customer');
      const query = requestUrl.searchParams.get('q');
      const orders = filterOrders(searchOrders(allOrders, query), customer);
      if (requestUrl.pathname === '/api/orders.csv') {
        res.writeHead(200, {
          'content-type': 'text/csv; charset=utf-8',
          'content-disposition': `attachment; filename="${customerCsvFilename(customer)}"`,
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
        customers,
        erp: erpName,
      }));
    }
    if (requestUrl.pathname === '/' || requestUrl.pathname === '/index.html') {
      res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
      return res.end(await fs.readFile(`${root}public/index.html`));
    }
    res.writeHead(404).end('Not found');
  };
}
