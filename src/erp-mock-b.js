// A second fake ERP with a different shape, the way another ERP would name things:
// upper-case field names, "Y"/"N" flags and its own timestamp field. Made-up data, read methods only.

const CUSTOMERS = ['Customer E', 'Customer F', 'Customer G'];
const PARTS = ['Bushing 25mm', 'Base plate', 'Pin 6x40', 'Cover ring'];

export function createErpB({ orders = 8, now = () => Date.now() } = {}) {
  let s = 42;
  const rand = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 2 ** 32);
  const pick = (arr) => arr[Math.floor(rand() * arr.length)];
  const yn = (p) => (rand() > p ? 'Y' : 'N');
  const rows = [];

  for (let i = 1; i <= orders; i++) {
    rows.push({
      ORDNAME: `SO26${String(i).padStart(4, '0')}`,
      CUSTDES: pick(CUSTOMERS),
      PARTNAME: pick(PARTS),
      QUANT: 5 * (1 + Math.floor(rand() * 30)),
      DUEDATE: new Date(now() + (3 + Math.floor(rand() * 25)) * 864e5).toISOString().slice(0, 10),
      MATERIAL_OK: yn(0.3),
      FIXTURE_OK: yn(0.4),
      GAUGES_OK: yn(0.2),
      CNC_PROGRAM_OK: yn(0.5),
      DRAWING_OK: yn(0.25),
      UDATE: new Date(now()).toISOString(),
    });
  }

  return {
    /** Rows changed after `since`, as frozen copies. Field names are this ERP's own. */
    async getOrders(since) {
      return rows.filter((r) => !since || r.UDATE > since).map((r) => Object.freeze({ ...r }));
    },
    /** Simulate one change in this ERP. */
    tick() {
      const row = pick(rows);
      row[pick(['MATERIAL_OK', 'FIXTURE_OK', 'GAUGES_OK', 'CNC_PROGRAM_OK', 'DRAWING_OK'])] = 'Y';
      row.UDATE = new Date(now()).toISOString();
      return row.ORDNAME;
    },
  };
}
