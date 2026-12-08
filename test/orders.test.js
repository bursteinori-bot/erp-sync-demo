import { test } from 'node:test';
import assert from 'node:assert/strict';
import { prepareOrders, summarize } from '../src/orders.js';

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
