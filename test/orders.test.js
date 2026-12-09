import { test } from 'node:test';
import assert from 'node:assert/strict';
import { filterOrders, prepareOrders, searchOrders, summarize } from '../src/orders.js';
import { toCsv } from '../src/csv.js';

test('searchOrders matches document numbers and parts case-insensitively without mutation', () => {
  const orders = [
    { docNum: 42, part: 'Widget A' },
    { docNum: 143, part: 'Other' },
    { docNum: 7, part: 'widget b' },
  ];
  const original = structuredClone(orders);

  assert.deepEqual(searchOrders(orders, '  4 '), [orders[0], orders[1]]);
  assert.deepEqual(searchOrders(orders, ' WIDGET '), [orders[0], orders[2]]);
  assert.deepEqual(orders, original);
});

test('searchOrders returns every order for an empty query and combines with customer filtering', () => {
  const orders = [
    { docNum: 42, customer: 'Customer A', part: 'Widget A' },
    { docNum: 143, customer: 'Customer B', part: 'Widget B' },
    { docNum: 7, customer: 'Customer A', part: 'Other' },
  ];

  assert.deepEqual(searchOrders(orders, ''), orders);
  assert.deepEqual(searchOrders(orders, '   '), orders);
  assert.deepEqual(
    filterOrders(searchOrders(orders, 'widget'), 'Customer A'),
    [orders[0]],
  );
});

test('filterOrders selects exact customer names without mutating input', () => {
  const orders = [
    { docNum: 1, customer: 'Customer A' },
    { docNum: 2, customer: 'Customer B' },
    { docNum: 3, customer: 'Customer A' },
  ];
  const original = structuredClone(orders);

  assert.deepEqual(filterOrders(orders, 'Customer A'), [orders[0], orders[2]]);
  assert.deepEqual(filterOrders(orders), orders);
  assert.deepEqual(orders, original);
});

test('filterOrders returns no orders for an unknown customer', () => {
  assert.deepEqual(filterOrders([{ customer: 'Customer A' }], 'Unknown'), []);
});

test('CSV export includes a UTF-8 BOM and escapes commas and quotes', () => {
  const orders = [{
    docNum: 42,
    customer: 'לקוח, "א"',
    part: 'Part A',
    quantity: 3,
    dueDate: '2026-12-10',
    ready: false,
    missing: ['Raw material', 'Fixtures'],
    overdue: true,
  }];

  assert.equal(
    toCsv(orders),
    '\uFEFForder,customer,part,quantity,due date,ready,missing,overdue\n42,"לקוח, ""א""",Part A,3,2026-12-10,false,"Raw material, Fixtures",true\n',
  );
});

test('CSV export quotes fields containing newlines', () => {
  const orders = [{
    docNum: 7,
    customer: 'Customer A\nCustomer B',
    part: 'Part A',
    quantity: 1,
    dueDate: '2026-12-10',
    ready: true,
    missing: [],
    overdue: false,
  }];

  assert.match(toCsv(orders), /"Customer A\nCustomer B"/);
});

test('CSV export neutralizes formula-like strings without changing numeric values', () => {
  const orders = [
    {
      docNum: 1,
      customer: '=1+1',
      part: 'Part A',
      quantity: -3,
      dueDate: '2026-12-10',
      ready: false,
      missing: [],
      overdue: false,
    },
    {
      docNum: 2,
      customer: '+SUM(A1)',
      part: 'Part A',
      quantity: 1,
      dueDate: '2026-12-10',
      ready: false,
      missing: [],
      overdue: false,
    },
    {
      docNum: 3,
      customer: '-cmd',
      part: 'Part A',
      quantity: 1,
      dueDate: '2026-12-10',
      ready: false,
      missing: [],
      overdue: false,
    },
    {
      docNum: 4,
      customer: '@x',
      part: 'Part A',
      quantity: 1,
      dueDate: '2026-12-10',
      ready: false,
      missing: [],
      overdue: false,
    },
    {
      docNum: 5,
      customer: '=x, y',
      part: 'Part A',
      quantity: 1,
      dueDate: '2026-12-10',
      ready: false,
      missing: [],
      overdue: false,
    },
  ];

  assert.equal(
    toCsv(orders),
    '\uFEFForder,customer,part,quantity,due date,ready,missing,overdue\n'
      + "1,'=1+1,Part A,-3,2026-12-10,false,,false\n"
      + "2,'+SUM(A1),Part A,1,2026-12-10,false,,false\n"
      + "3,'-cmd,Part A,1,2026-12-10,false,,false\n"
      + "4,'@x,Part A,1,2026-12-10,false,,false\n"
      + '5,"\'=x, y",Part A,1,2026-12-10,false,,false\n',
  );
});

test('summarize counts blocked, ready, and overdue orders without mutating input', () => {
  const orders = [
    { ready: false, overdue: true },
    { ready: true, overdue: true },
    { ready: false, overdue: false },
    { ready: true, overdue: false },
  ];
  const original = structuredClone(orders);

  assert.deepEqual(summarize(orders), { blocked: 2, ready: 2, overdue: 2 });
  assert.deepEqual(orders, original);
});

test('summarize returns zero counts for an empty order list', () => {
  assert.deepEqual(summarize([]), { blocked: 0, ready: 0, overdue: 0 });
});

test('orders are sorted by due date and marked overdue relative to the injected date', () => {
  const orders = [
    { docNum: 3, dueDate: '2026-12-10', ready: true },
    { docNum: 1, dueDate: '2026-12-07', ready: false },
    { docNum: 2, dueDate: '2026-12-08', ready: true },
    { docNum: 4, dueDate: '2026-12-09', ready: false },
  ];

  const result = prepareOrders(orders, new Date('2026-12-08T17:00:00Z'));

  assert.deepEqual(result.filter(({ ready }) => !ready).map(({ docNum }) => docNum), [1, 4]);
  assert.deepEqual(result.filter(({ ready }) => ready).map(({ docNum }) => docNum), [2, 3]);
  assert.deepEqual(result.map(({ overdue }) => overdue), [true, false, false, false]);
});

test('preparing orders does not mutate the source orders', () => {
  const orders = [{ docNum: 1, dueDate: '2026-12-07', ready: false }];
  const original = structuredClone(orders);

  prepareOrders(orders, new Date('2026-12-08T17:00:00Z'));

  assert.deepEqual(orders, original);
});

test('overdue status uses the Jerusalem date at the UTC date boundary', () => {
  const orderDueToday = [{ dueDate: '2026-12-08' }];
  const orderDueYesterday = [{ dueDate: '2026-12-07' }];

  assert.equal(prepareOrders(orderDueYesterday, new Date('2026-12-07T23:30:00Z'))[0].overdue, true);
  assert.equal(prepareOrders(orderDueToday, new Date('2026-12-08T00:30:00Z'))[0].overdue, false);
});

test('overdue status uses the TZ_NAME environment time zone when configured', () => {
  const previousTimeZone = process.env.TZ_NAME;
  process.env.TZ_NAME = 'America/Los_Angeles';

  try {
    assert.equal(
      prepareOrders([{ dueDate: '2026-12-07' }], new Date('2026-12-08T00:30:00Z'))[0].overdue,
      false,
    );
  } finally {
    if (previousTimeZone === undefined) {
      delete process.env.TZ_NAME;
    } else {
      process.env.TZ_NAME = previousTimeZone;
    }
  }
});
