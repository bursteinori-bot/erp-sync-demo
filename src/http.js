import { createHash } from 'node:crypto';
import { promises as fs } from 'node:fs';
import { filterOrders, prepareOrders, searchOrders, summarize } from './orders.js';
import { toCsv } from './csv.js';
import { getSyncHealth } from './health.js';

/** Send a body with a content-derived ETag, or an empty 304 for a matching validator. */
function sendWithEtag(req, res, body, headers) {
  const etag = `"${createHash('sha1').update(body).digest('hex')}"`;
  const ifNoneMatch = req.headers['if-none-match'];
  const matches = ifNoneMatch?.split(',').some((tag) => {
    const candidate = tag.trim();
    return candidate === '*' || candidate.replace(/^W\//, '') === etag;
  });

  res.writeHead(matches ? 304 : 200, { ...headers, 'cache-control': 'no-cache', etag });
  return res.end(matches ? undefined : body);
}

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
        return sendWithEtag(req, res, toCsv(orders), {
          'content-type': 'text/csv; charset=utf-8',
          'content-disposition': `attachment; filename="${customerCsvFilename(customer)}"`,
        });
      }
      const body = JSON.stringify({
        lastSync: store.state.lastSync,
        intervalMinutes: minutes,
        now: currentTime.toISOString(),
        health: getSyncHealth(store.state.lastSync, minutes, currentTime),
        orders,
        summary: summarize(orders),
        customers,
        erp: erpName,
      });
      return sendWithEtag(req, res, body, { 'content-type': 'application/json' });
    }
    if (requestUrl.pathname === '/' || requestUrl.pathname === '/index.html') {
      res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
      return res.end(await fs.readFile(`${root}public/index.html`));
    }
    res.writeHead(404).end('Not found');
  };
}
