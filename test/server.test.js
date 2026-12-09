import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { createRequestHandler, customerCsvFilename } from '../src/http.js';
import { prepareOrders, summarize } from '../src/orders.js';

/** Request the health endpoint through the real HTTP handler. */
async function requestHealth(lastSync, currentTime) {
  const server = createServer(createRequestHandler({
    root: '',
    store: { state: { lastSync, orders: {} } },
    minutes: 5,
    erpName: 'a',
    now: () => new Date(currentTime),
  }));
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));

  try {
    const response = await fetch(`http://127.0.0.1:${server.address().port}/api/health`);
    return { status: response.status, body: await response.json() };
  } finally {
    await new Promise((resolve, reject) => {
      server.close((error) => error ? reject(error) : resolve());
    });
  }
}

/** Request the Prometheus metrics endpoint through the real HTTP handler. */
async function requestMetrics(store, currentTime, syncMetrics) {
  const server = createServer(createRequestHandler({
    root: '',
    store,
    minutes: 5,
    erpName: 'a',
    now: () => new Date(currentTime),
    syncMetrics,
  }));
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));

  try {
    const response = await fetch(`http://127.0.0.1:${server.address().port}/metrics`);
    return { response, body: await response.text() };
  } finally {
    await new Promise((resolve, reject) => {
      server.close((error) => error ? reject(error) : resolve());
    });
  }
}

test('health endpoint reports healthy syncs within two intervals', async () => {
  const result = await requestHealth(
    '2026-12-08T12:00:00Z',
    '2026-12-08T12:10:00Z',
  );

  assert.equal(result.status, 200);
  assert.deepEqual(result.body, {
    ok: true,
    lastSync: '2026-12-08T12:00:00Z',
    lateBy: 0,
  });
});

test('health endpoint reports minutes late after two intervals', async () => {
  const result = await requestHealth(
    '2026-12-08T12:00:00Z',
    '2026-12-08T12:11:30Z',
  );

  assert.equal(result.status, 503);
  assert.deepEqual(result.body, {
    ok: false,
    lastSync: '2026-12-08T12:00:00Z',
    lateBy: 1.5,
  });
});

test('health endpoint reports a missing first sync as unhealthy', async () => {
  const result = await requestHealth(null, '2026-12-08T12:00:00Z');

  assert.equal(result.status, 503);
  assert.deepEqual(result.body, {
    ok: false,
    lastSync: null,
    lateBy: null,
  });
});

test('/metrics exposes uncached Prometheus metrics for all orders and sync totals', async () => {
  const currentTime = '2026-12-08T12:00:00Z';
  const store = {
    state: {
      lastSync: '2026-12-08T11:59:30Z',
      orders: {
        1: { docNum: 1, customer: 'Customer A', dueDate: '2026-12-07', ready: true },
        2: { docNum: 2, customer: 'Customer B', dueDate: '2026-12-09', ready: true },
        3: { docNum: 3, customer: 'Customer A', dueDate: '2026-12-08', ready: false },
        4: { docNum: 4, customer: 'Customer B', dueDate: '2026-12-10', ready: false },
      },
    },
  };
  const syncMetrics = { runs: 3, changedOrders: 7, failures: 2 };
  const { response, body } = await requestMetrics(store, currentTime, syncMetrics);
  const summary = summarize(prepareOrders(
    Object.values(store.state.orders),
    new Date(currentTime),
  ));
  const expectedMetrics = [
    ['erp_sync_last_success_timestamp_seconds', Date.parse(store.state.lastSync) / 1000],
    ['erp_sync_age_seconds', 30],
    ['erp_orders{status="ready"}', summary.ready],
    ['erp_orders{status="blocked"}', summary.blocked],
    ['erp_orders_overdue', summary.overdue],
    ['erp_sync_runs_total', syncMetrics.runs],
    ['erp_sync_changed_orders_total', syncMetrics.changedOrders],
    ['erp_sync_failures_total', syncMetrics.failures],
  ];
  const secondClock = await requestMetrics(store, '2026-12-08T12:00:01Z', syncMetrics);

  assert.equal(response.status, 200);
  assert.match(response.headers.get('content-type'), /^text\/plain; version=0\.0\.4/);
  assert.equal(response.headers.get('cache-control'), 'no-store');
  assert.equal(response.headers.get('etag'), null);
  assert.equal(secondClock.response.headers.get('etag'), null);
  assert.notEqual(body, secondClock.body);
  assert.match(secondClock.body, /^erp_sync_age_seconds 31$/m);
  for (const name of [
    'erp_sync_last_success_timestamp_seconds',
    'erp_sync_age_seconds',
    'erp_orders',
    'erp_orders_overdue',
    'erp_sync_runs_total',
    'erp_sync_changed_orders_total',
    'erp_sync_failures_total',
  ]) {
    assert.match(body, new RegExp(`^# HELP ${name} .+$`, 'm'));
    assert.match(body, new RegExp(`^# TYPE ${name} (gauge|counter)$`, 'm'));
  }
  for (const [sample, value] of expectedMetrics) {
    assert.match(body, new RegExp(`^${sample.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')} ${value}$`, 'm'));
  }
});

test('/metrics reports infinite sync age before the first successful sync', async () => {
  const { body } = await requestMetrics(
    { state: { lastSync: null, orders: {} } },
    '2026-12-08T12:00:00Z',
    { runs: 0, changedOrders: 0 },
  );

  assert.match(body, /^erp_sync_last_success_timestamp_seconds 0$/m);
  assert.match(body, /^erp_sync_age_seconds \+Inf$/m);
});

test('orders API includes the health result used by the screen', async () => {
  const server = createServer(createRequestHandler({
    root: '',
    store: { state: { lastSync: '2026-12-08T12:00:00Z', orders: {} } },
    minutes: 5,
    erpName: 'a',
    now: () => new Date('2026-12-08T12:11:30Z'),
  }));
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));

  try {
    const response = await fetch(`http://127.0.0.1:${server.address().port}/api/orders`);
    const body = await response.json();

    assert.deepEqual(body.health, {
      ok: false,
      lastSync: '2026-12-08T12:00:00Z',
      lateBy: 1.5,
    });
  } finally {
    await new Promise((resolve, reject) => {
      server.close((error) => error ? reject(error) : resolve());
    });
  }
});

test('orders API combines customer and search filters and summarizes matching orders', async () => {
  const server = createServer(createRequestHandler({
    root: '',
    store: {
      state: {
        lastSync: '2026-12-08T12:00:00Z',
        orders: {
          1: { docNum: 1, customer: 'Customer A', dueDate: '2026-12-10', ready: true },
          2: { docNum: 2, customer: 'Customer B', dueDate: '2026-12-10', ready: false },
          3: { docNum: 3, customer: 'Customer A', dueDate: '2026-12-07', ready: false },
        },
      },
    },
    minutes: 5,
    erpName: 'a',
    now: () => new Date('2026-12-08T12:00:00Z'),
  }));
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));

  try {
    const response = await fetch(
      `http://127.0.0.1:${server.address().port}/api/orders?customer=Customer%20A&q=3`,
    );
    const body = await response.json();

    assert.deepEqual(body.orders.map(({ docNum }) => docNum), [3]);
    assert.deepEqual(body.summary, { blocked: 1, ready: 0, overdue: 1 });
    assert.deepEqual(body.customers, ['Customer A', 'Customer B']);
  } finally {
    await new Promise((resolve, reject) => {
      server.close((error) => error ? reject(error) : resolve());
    });
  }
});

test('CSV endpoint returns the prepared orders as a downloadable CSV', async () => {
  const store = {
    state: {
      orders: {
        42: {
          docNum: 42,
          customer: 'Customer A',
          part: 'Part A',
          quantity: 3,
          dueDate: '2026-12-10',
          ready: true,
          missing: [],
        },
      },
    },
  };
  const server = createServer(createRequestHandler({
    root: '',
    store,
    minutes: 5,
    erpName: 'a',
    now: () => new Date('2026-12-08T12:00:00Z'),
  }));
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));

  try {
    const response = await fetch(`http://127.0.0.1:${server.address().port}/api/orders.csv`);

    assert.equal(response.status, 200);
    assert.match(response.headers.get('content-type'), /text\/csv; charset=utf-8/);
    assert.equal(response.headers.get('content-disposition'), 'attachment; filename="orders.csv"');
    const body = Buffer.from(await response.arrayBuffer()).toString('utf8');
    assert.equal(
      body,
      '\uFEFForder,customer,part,quantity,due date,ready,missing,overdue\n42,Customer A,Part A,3,2026-12-10,true,,false\n',
    );
  } finally {
    await new Promise((resolve, reject) => {
      server.close((error) => error ? reject(error) : resolve());
    });
  }
});

test('CSV endpoint filters by customer and names the download safely', async () => {
  const server = createServer(createRequestHandler({
    root: '',
    store: {
      state: {
        orders: {
          42: {
            docNum: 42,
            customer: 'Customer A',
            part: 'Part A',
            quantity: 3,
            dueDate: '2026-12-10',
            ready: true,
            missing: [],
          },
          43: {
            docNum: 43,
            customer: 'Customer B',
            part: 'Part B',
            quantity: 2,
            dueDate: '2026-12-11',
            ready: false,
            missing: ['Fixtures'],
          },
        },
      },
    },
    minutes: 5,
    erpName: 'a',
    now: () => new Date('2026-12-08T12:00:00Z'),
  }));
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));

  try {
    const response = await fetch(
      `http://127.0.0.1:${server.address().port}/api/orders.csv?customer=Customer%20A`,
    );
    const body = Buffer.from(await response.arrayBuffer()).toString('utf8');

    assert.equal(
      response.headers.get('content-disposition'),
      'attachment; filename="orders-customer-a.csv"',
    );
    assert.match(body, /42,Customer A,/);
    assert.doesNotMatch(body, /Customer B/);
  } finally {
    await new Promise((resolve, reject) => {
      server.close((error) => error ? reject(error) : resolve());
    });
  }
});

test('CSV endpoint searches by query together with the customer filter', async () => {
  const server = createServer(createRequestHandler({
    root: '',
    store: {
      state: {
        orders: {
          42: {
            docNum: 42,
            customer: 'Customer A',
            part: 'Widget A',
            quantity: 3,
            dueDate: '2026-12-10',
            ready: true,
            missing: [],
          },
          43: {
            docNum: 43,
            customer: 'Customer B',
            part: 'widget B',
            quantity: 2,
            dueDate: '2026-12-11',
            ready: false,
            missing: ['Fixtures'],
          },
          44: {
            docNum: 44,
            customer: 'Customer A',
            part: 'Other',
            quantity: 1,
            dueDate: '2026-12-12',
            ready: false,
            missing: ['Fixtures'],
          },
        },
      },
    },
    minutes: 5,
    erpName: 'a',
    now: () => new Date('2026-12-08T12:00:00Z'),
  }));
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));

  try {
    const response = await fetch(
      `http://127.0.0.1:${server.address().port}/api/orders.csv?q=%20WIDGET%20&customer=Customer%20A`,
    );
    const body = Buffer.from(await response.arrayBuffer()).toString('utf8');

    assert.match(body, /42,Customer A,Widget A,/);
    assert.doesNotMatch(body, /Customer B|Other/);
  } finally {
    await new Promise((resolve, reject) => {
      server.close((error) => error ? reject(error) : resolve());
    });
  }
});

test('orders endpoints return body-based ETags and honor matching If-None-Match', async () => {
  let currentTime = '2026-12-08T12:00:00Z';
  const store = {
    state: {
      lastSync: '2026-12-08T12:00:00Z',
      orders: {
        42: {
          docNum: 42,
          customer: 'Customer A',
          part: 'Widget A',
          quantity: 3,
          dueDate: '2026-12-10',
          ready: true,
          missing: [],
        },
        43: {
          docNum: 43,
          customer: 'Customer B',
          part: 'Widget B',
          quantity: 2,
          dueDate: '2026-12-11',
          ready: false,
          missing: ['Fixtures'],
        },
      },
    },
  };
  const server = createServer(createRequestHandler({
    root: '',
    store,
    minutes: 5,
    erpName: 'a',
    now: () => new Date(currentTime),
  }));
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));

  try {
    const url = `http://127.0.0.1:${server.address().port}`;
    const response = await fetch(`${url}/api/orders`);
    const etag = response.headers.get('etag');

    assert.equal(response.status, 200);
    assert.match(etag, /^"[a-f0-9]+"$/);
    assert.ok(response.headers.get('date'));
    const body = await response.json();
    assert.equal(Object.hasOwn(body, 'now'), false);

    const notModified = await fetch(`${url}/api/orders`, {
      headers: { 'if-none-match': etag },
    });
    assert.equal(notModified.status, 304);
    assert.equal(await notModified.text(), '');

    const filtered = await fetch(`${url}/api/orders?customer=Customer%20A`);
    assert.notEqual(filtered.headers.get('etag'), etag);

    const searched = await fetch(`${url}/api/orders?q=Widget%20B`);
    assert.notEqual(searched.headers.get('etag'), etag);

    currentTime = '2026-12-08T12:00:01Z';
    const secondNotModified = await fetch(`${url}/api/orders`, {
      headers: { 'if-none-match': etag },
    });
    assert.equal(secondNotModified.status, 304);
    assert.equal(secondNotModified.headers.get('etag'), etag);
    assert.equal(await secondNotModified.text(), '');

    store.state.orders[42].quantity = 4;
    const changed = await fetch(`${url}/api/orders`);
    assert.notEqual(changed.headers.get('etag'), etag);

    const csv = await fetch(`${url}/api/orders.csv`);
    const csvEtag = csv.headers.get('etag');
    assert.match(csvEtag, /^"[a-f0-9]+"$/);
    await csv.arrayBuffer();
    const unchangedCsv = await fetch(`${url}/api/orders.csv`, {
      headers: { 'if-none-match': csvEtag },
    });
    assert.equal(unchangedCsv.status, 304);
    assert.equal(await unchangedCsv.text(), '');
  } finally {
    await new Promise((resolve, reject) => {
      server.close((error) => error ? reject(error) : resolve());
    });
  }
});

test('CSV filename helper strips unsafe customer characters', () => {
  assert.equal(customerCsvFilename('Customer A / B!?'), 'orders-customer-a-b.csv');
});
