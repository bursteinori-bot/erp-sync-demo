import { test } from 'node:test';
import assert from 'node:assert/strict';
import { promises as fs } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createStore } from '../src/store.js';

test('loading a missing store starts with an empty state', async (t) => {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'erp-sync-store-'));
  t.after(() => fs.rm(directory, { recursive: true, force: true }));
  const store = createStore(path.join(directory, 'store.json'));

  assert.deepEqual(await store.load(), { lastSync: null, orders: {} });
});

test('loading a corrupt store throws and leaves its file untouched', async (t) => {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'erp-sync-store-'));
  t.after(() => fs.rm(directory, { recursive: true, force: true }));
  const file = path.join(directory, 'store.json');
  const contents = '{"orders":';
  await fs.writeFile(file, contents);
  const store = createStore(file);

  await assert.rejects(store.load(), /Failed to load store file/);
  assert.equal(await fs.readFile(file, 'utf8'), contents);
});
