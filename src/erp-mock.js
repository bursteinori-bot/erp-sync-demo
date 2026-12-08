// A fake ERP with made-up data. It exposes READ methods only: the sync can never write back.
// tick() stands in for people working in the ERP, so the demo has something to sync.

const CUSTOMERS = ['Customer A', 'Customer B', 'Customer C', 'Customer D'];
const PARTS = ['Bracket 40mm', 'Flange DN50', 'Shaft 12x200', 'Housing cover', 'Spacer ring'];

function seededRandom(seed) {
  let s = seed >>> 0;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 2 ** 32);
}

export function createErp({ seed = 7, orders = 12, now = () => Date.now() } = {}) {
  const rand = seededRandom(seed);
  const pick = (arr) => arr[Math.floor(rand() * arr.length)];
  const rows = [];

  for (let i = 1; i <= orders; i++) {
    rows.push({
      docNum: 1000 + i,
      customer: pick(CUSTOMERS),
      part: pick(PARTS),
      quantity: 10 * (1 + Math.floor(rand() * 20)),
      dueDate: new Date(now() + (2 + Math.floor(rand() * 30)) * 864e5).toISOString().slice(0, 10),
      materialAllocated: rand() > 0.3,
      fixturesReady: rand() > 0.4,
      measuringToolsReady: rand() > 0.2,
      programReady: rand() > 0.5,
      drawingApproved: rand() > 0.25,
      updatedAt: new Date(now()).toISOString(),
    });
  }

  return {
    /** Orders changed after `since` (ISO string), as frozen copies. */
    async listOrders({ since } = {}) {
      return rows
        .filter((r) => !since || r.updatedAt > since)
        .map((r) => Object.freeze({ ...r }));
    },
    /** Simulate one change in the ERP: a readiness flag flips on a random order. */
    tick() {
      const row = pick(rows);
      const flag = pick(['materialAllocated', 'fixturesReady', 'measuringToolsReady', 'programReady', 'drawingApproved']);
      row[flag] = true;
      row.updatedAt = new Date(now()).toISOString();
      return row.docNum;
    },
  };
}
