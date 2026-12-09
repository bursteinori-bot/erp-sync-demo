import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createErp } from '../src/erp-mock.js';
import { memoryStore } from '../src/store.js';
import { syncOnce, gateChanges, startSync } from '../src/sync.js';
import { readiness } from '../src/readiness.js';

function clock(start = Date.parse('2026-12-01T08:00:00Z')) {
  let t = start;
  return { now: () => t, iso: () => new Date(t).toISOString(), advance: (ms) => (t += ms) };
}

test('readiness lists what is missing', () => {
  const r = readiness({ materialAllocated: true, fixturesReady: false, measuringToolsReady: true, programReady: false, drawingApproved: true });
  assert.equal(r.ready, false);
  assert.deepEqual(r.missing, ['Fixtures', 'Programming']);
  assert.equal(r.done, 3);
  assert.equal(r.total, 5);
});

test('an order is not ready until its drawing is approved', () => {
  const r = readiness({ materialAllocated: true, fixturesReady: true, measuringToolsReady: true, programReady: true, drawingApproved: false });
  assert.equal(r.ready, false);
  assert.deepEqual(r.missing, ['Drawing approved']);
});

test('the fake ERP provides drawingApproved on every order', async () => {
  const rows = await createErp({ orders: 5 }).listOrders();
  for (const row of rows) assert.equal(typeof row.drawingApproved, 'boolean');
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

test('sync overlaps the lastSync boundary without duplicating history', async () => {
  const c = clock();
  const row = {
    docNum: 1042,
    updatedAt: new Date(c.now() - 1000).toISOString(),
    materialAllocated: true,
    fixturesReady: false,
    measuringToolsReady: true,
    programReady: false,
    drawingApproved: true,
  };
  const erp = {
    async listOrders({ since } = {}) {
      return !since || row.updatedAt > since ? [{ ...row }] : [];
    },
  };
  const store = memoryStore();

  await syncOnce(erp, store, c.iso);
  row.programReady = true;
  row.updatedAt = store.state.lastSync;
  c.advance(1000);

  assert.deepEqual(await syncOnce(erp, store, c.iso), [row.docNum]);
  const history = store.state.orders[row.docNum].history;
  assert.equal(history.length, 1);
  assert.deepEqual(await syncOnce(erp, store, c.iso), []);
  assert.equal(store.state.orders[row.docNum].history.length, 1);
});

test('the ERP hands out frozen copies, so the sync cannot write back', async () => {
  const erp = createErp({ orders: 1 });
  const [row] = await erp.listOrders();
  assert.throws(() => { 'use strict'; row.programReady = true; });
});

test('each order keeps a history of what changed at the gate', async () => {
  const c = clock();
  const erp = createErp({ orders: 3, now: c.now });
  const store = memoryStore();
  c.advance(1000);
  await syncOnce(erp, store, c.iso);
  c.advance(60_000);
  const docNum = erp.tick();
  c.advance(1000);
  await syncOnce(erp, store, c.iso);
  const { history } = store.state.orders[docNum];
  // tick() may set a flag that was already true; then nothing changed and there is no entry.
  for (const entry of history) {
    assert.ok(entry.changes.length > 0);
    for (const ch of entry.changes) assert.equal(ch.ready, true);
  }
  const untouched = Object.values(store.state.orders).filter((o) => o.docNum !== docNum);
  for (const o of untouched) assert.deepEqual(o.history, []);
});

test('gateChanges lists only the checks that flipped', () => {
  const prev = { materialAllocated: false, fixturesReady: true, measuringToolsReady: true, programReady: false };
  const next = { ...prev, materialAllocated: true };
  assert.deepEqual(gateChanges(prev, next), [{ field: 'materialAllocated', label: 'Raw material', ready: true }]);
});

test('history is capped', async () => {
  const c = clock();
  const erp = createErp({ orders: 1, now: c.now });
  const store = memoryStore();
  await syncOnce(erp, store, c.iso);
  for (let i = 0; i < 30; i++) {
    const order = store.state.orders[1001];
    order.programReady = !order.programReady; // fake a different previous state each pass
    c.advance(60_000); erp.tick(); c.advance(1000);
    await syncOnce(erp, store, c.iso);
  }
  assert.ok(store.state.orders[1001].history.length <= 10);
});

test('startSync reports a failed ERP call and continues on the next run', async () => {
  const originalSetInterval = globalThis.setInterval;
  const originalClearInterval = globalThis.clearInterval;
  let intervalCallback;
  globalThis.setInterval = (callback) => {
    intervalCallback = callback;
    return 1;
  };
  globalThis.clearInterval = () => {};

  try {
    const store = memoryStore();
    store.state.lastSync = '2026-12-01T08:00:00.000Z';
    const initialLastSync = store.state.lastSync;
    const errors = [];
    let attempts = 0;
    let completedNextRun;
    const nextRun = new Promise((resolve) => { completedNextRun = resolve; });
    const erp = {
      async listOrders() {
        attempts += 1;
        if (attempts === 1) throw new Error('ERP down');
        return [];
      },
    };

    const stop = startSync(erp, store, {
      minutes: 1,
      onError: (error) => errors.push(error),
      onSync: completedNextRun,
    });

    await new Promise((resolve) => setImmediate(resolve));
    assert.equal(errors.length, 1);
    assert.equal(errors[0].message, 'ERP down');
    assert.equal(store.state.lastSync, initialLastSync);

    await intervalCallback();
    assert.equal(attempts, 2);
    assert.notEqual(store.state.lastSync, initialLastSync);
    await nextRun;
    stop();
  } finally {
    globalThis.setInterval = originalSetInterval;
    globalThis.clearInterval = originalClearInterval;
  }
});
