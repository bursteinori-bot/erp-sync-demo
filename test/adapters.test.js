import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createErpB } from '../src/erp-mock-b.js';
import { createErpC } from '../src/erp-mock-c.js';
import { adaptB, adaptC, fromB, fromC } from '../src/adapters.js';
import { memoryStore } from '../src/store.js';
import { syncOnce } from '../src/sync.js';

test('fromB maps ERP B fields to the common shape', () => {
  const order = fromB({
    ORDNAME: 'SO260001', CUSTDES: 'Customer E', PARTNAME: 'Pin 6x40', QUANT: 20, DUEDATE: '2026-12-20',
    MATERIAL_OK: 'Y', FIXTURE_OK: 'N', GAUGES_OK: 'Y', CNC_PROGRAM_OK: 'N', DRAWING_OK: 'Y', UDATE: '2026-12-08T10:00:00.000Z',
  });
  assert.deepEqual(order, {
    docNum: 'SO260001', customer: 'Customer E', part: 'Pin 6x40', quantity: 20, dueDate: '2026-12-20',
    materialAllocated: true, fixturesReady: false, measuringToolsReady: true, programReady: false, drawingApproved: true,
    updatedAt: '2026-12-08T10:00:00.000Z',
  });
});

test('the same sync runs unchanged against ERP B', async () => {
  let t = Date.parse('2026-12-01T08:00:00Z');
  const now = () => t;
  const erp = adaptB(createErpB({ orders: 4, now }));
  const store = memoryStore();
  t += 1000;
  const first = await syncOnce(erp, store, () => new Date(t).toISOString());
  assert.equal(first.length, 4);
  t += 60_000;
  const changedName = erp.tick();
  t += 1000;
  const second = await syncOnce(erp, store, () => new Date(t).toISOString());
  assert.deepEqual(second, [changedName]);
  assert.equal(typeof store.state.orders[changedName].ready, 'boolean');
});

test('ERP B rows come out frozen too', async () => {
  const [row] = await adaptB(createErpB({ orders: 1 })).listOrders();
  assert.throws(() => { 'use strict'; row.programReady = true; });
});

test('ERP B provides the drawing approval through the adapter', async () => {
  const rows = await adaptB(createErpB({ orders: 4 })).listOrders();
  for (const row of rows) assert.equal(typeof row.drawingApproved, 'boolean');
});

test('fromC maps ERP C fields and converts its status flags to booleans', () => {
  const order = fromC({
    id: 'C-0001', client: 'Customer H', item: 'Clamp 18mm', qty: 25, due: '2026-12-20',
    status: { material: 1, fixture: 0, gauge: 1, program: 0, drawing: 1 },
    modified: Date.parse('2026-12-08T10:00:00.000Z'),
  });
  assert.deepEqual(order, {
    docNum: 'C-0001', customer: 'Customer H', part: 'Clamp 18mm', quantity: 25, dueDate: '2026-12-20',
    materialAllocated: true, fixturesReady: false, measuringToolsReady: true, programReady: false,
    drawingApproved: true, updatedAt: '2026-12-08T10:00:00.000Z',
  });
  for (const field of ['materialAllocated', 'fixturesReady', 'measuringToolsReady', 'programReady', 'drawingApproved']) {
    assert.equal(typeof order[field], 'boolean');
  }
});

test('the same sync runs unchanged against ERP C', async () => {
  let t = Date.parse('2026-12-01T08:00:00Z');
  const erp = adaptC(createErpC({ orders: 4, now: () => t }));
  const store = memoryStore();
  t += 1000;
  const first = await syncOnce(erp, store, () => new Date(t).toISOString());
  assert.equal(first.length, 4);
  t += 60_000;
  const changedName = erp.tick();
  t += 1000;
  const second = await syncOnce(erp, store, () => new Date(t).toISOString());
  assert.deepEqual(second, [changedName]);
  assert.equal(typeof store.state.orders[changedName].ready, 'boolean');
});

test('ERP C rows and adapter copies come out frozen', async () => {
  const [sourceRow] = await createErpC({ orders: 1 }).getOrders();
  assert.throws(() => { sourceRow.status.material = 0; });

  const [row] = await adaptC(createErpC({ orders: 1 })).listOrders();
  assert.throws(() => { 'use strict'; row.programReady = true; });
});
