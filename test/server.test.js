import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { createRequestHandler } from '../src/http.js';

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
