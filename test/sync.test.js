import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createErp } from '../src/erp-mock.js';
import { memoryStore } from '../src/store.js';
import { syncOnce } from '../src/sync.js';
import { readiness } from '../src/readiness.js';

function clock(start = Date.parse('2026-12-01T08:00:00Z')) {
  let t = start;
  return { now: () => t, iso: () => new Date(t).toISOString(), advance: (ms) => (t += ms) };
}

test('readiness lists what is missing', () => {
  const r = readiness({ materialAllocated: true, fixturesReady: false, measuringToolsReady: true, programReady: false });
  assert.equal(r.ready, false);
  assert.deepEqual(r.missing, ['Fixtures', 'Programming']);
});

test('first sync copies every order', async () => {
  const c = clock();
  const erp = createErp({ orders: 5, now: c.now });
  const store = memoryStore();
  c.advance(1000);
  const changed = await syncOnce(erp, store, c.iso);
  assert.equal(changed.length, 5);
  assert.equal(Object.keys(store.state.orders).length, 5);
});

test('second sync picks up only what changed', async () => {
  const c = clock();
  const erp = createErp({ orders: 5, now: c.now });
  const store = memoryStore();
  c.advance(1000);
  await syncOnce(erp, store, c.iso);
  c.advance(60_000);
  const docNum = erp.tick();
  c.advance(1000);
  const changed = await syncOnce(erp, store, c.iso);
  assert.deepEqual(changed, [docNum]);
});

test('the ERP hands out frozen copies, so the sync cannot write back', async () => {
  const erp = createErp({ orders: 1 });
  const [row] = await erp.listOrders();
  assert.throws(() => { 'use strict'; row.programReady = true; });
});
