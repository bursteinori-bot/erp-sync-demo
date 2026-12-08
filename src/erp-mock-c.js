// A third fake ERP with compact field names and numeric readiness flags. All data is made up.

const CUSTOMERS = ['Customer H', 'Customer I', 'Customer J'];
const ITEMS = ['Clamp 18mm', 'Mount 32mm', 'Roller 45mm', 'Plate 70mm'];
const STATUS_FIELDS = ['material', 'fixture', 'gauge', 'program', 'drawing'];

/** Create ERP C with made-up orders and read-only order access. */
export function createErpC({ orders = 8, now = () => Date.now() } = {}) {
  let seed = 73;
  const rand = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 32);
  const pick = (items) => items[Math.floor(rand() * items.length)];
  const rows = [];

  for (let i = 1; i <= orders; i++) {
    rows.push({
      id: `C-${String(i).padStart(4, '0')}`,
      client: pick(CUSTOMERS),
      item: pick(ITEMS),
      qty: 5 * (1 + Math.floor(rand() * 30)),
      due: new Date(now() + (3 + Math.floor(rand() * 25)) * 864e5).toISOString().slice(0, 10),
      status: Object.fromEntries(STATUS_FIELDS.map((field) => [field, rand() > 0.4 ? 1 : 0])),
      modified: now(),
    });
  }

  return {
    /** Rows changed after `since`, as frozen copies with a frozen status object. */
    async getOrders(since) {
      const sinceMs = since ? Date.parse(since) : -Infinity;
      return rows
        .filter((row) => row.modified > sinceMs)
        .map((row) => Object.freeze({ ...row, status: Object.freeze({ ...row.status }) }));
    },
    /** Simulate one change in the ERP without exposing a write method. */
    tick() {
      const row = pick(rows);
      row.status[pick(STATUS_FIELDS)] = 1;
      row.modified = now();
      return row.id;
    },
  };
}
