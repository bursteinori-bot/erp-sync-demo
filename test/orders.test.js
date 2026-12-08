import { test } from 'node:test';
import assert from 'node:assert/strict';
import { prepareOrders } from '../src/orders.js';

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
