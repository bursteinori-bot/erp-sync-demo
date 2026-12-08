import { promises as fs } from 'node:fs';
import path from 'node:path';

// A tiny JSON-file store for the synced copy. The ERP stays the source of truth.
export function createStore(file) {
  let state = { lastSync: null, orders: {} };
  return {
    async load() {
      try {
        state = JSON.parse(await fs.readFile(file, 'utf8'));
      } catch (error) {
        if (error.code !== 'ENOENT') {
          throw new Error(`Failed to load store file ${file}: ${error.message}`, { cause: error });
        }
      }
      return state;
    },
    async save() {
      await fs.mkdir(path.dirname(file), { recursive: true });
      await fs.writeFile(file, JSON.stringify(state, null, 2));
    },
    get state() { return state; },
  };
}

/** In-memory store with the same shape, for tests. */
export function memoryStore() {
  const state = { lastSync: null, orders: {} };
  return { async load() { return state; }, async save() {}, get state() { return state; } };
}
