// Adapters turn each ERP's own rows into the one order shape the sync understands:
// { docNum, customer, part, quantity, dueDate, materialAllocated, fixturesReady, measuringToolsReady, programReady, drawingApproved, updatedAt }
// The sync only ever calls listOrders({ since }), so a new ERP needs a new adapter, never a change to the sync.

/** Map one row of ERP "B" to the common order shape. */
export function fromB(row) {
  return {
    docNum: row.ORDNAME,
    customer: row.CUSTDES,
    part: row.PARTNAME,
    quantity: row.QUANT,
    dueDate: row.DUEDATE,
    materialAllocated: row.MATERIAL_OK === 'Y',
    fixturesReady: row.FIXTURE_OK === 'Y',
    measuringToolsReady: row.GAUGES_OK === 'Y',
    programReady: row.CNC_PROGRAM_OK === 'Y',
    drawingApproved: row.DRAWING_OK === 'Y',
    updatedAt: row.UDATE,
  };
}

/** Wrap ERP "B" so it looks like the common read-only interface. */
export function adaptB(erpB) {
  return {
    async listOrders({ since } = {}) {
      return (await erpB.getOrders(since)).map((row) => Object.freeze(fromB(row)));
    },
    tick: () => erpB.tick(),
  };
}

/** Map one row of ERP "C" to the common order shape. */
export function fromC(row) {
  return {
    docNum: row.id,
    customer: row.client,
    part: row.item,
    quantity: row.qty,
    dueDate: row.due,
    materialAllocated: row.status.material === 1,
    fixturesReady: row.status.fixture === 1,
    measuringToolsReady: row.status.gauge === 1,
    programReady: row.status.program === 1,
    drawingApproved: row.status.drawing === 1,
    updatedAt: new Date(row.modified).toISOString(),
  };
}

/** Wrap ERP "C" so it looks like the common read-only interface. */
export function adaptC(erpC) {
  return {
    async listOrders({ since } = {}) {
      return (await erpC.getOrders(since)).map((row) => Object.freeze(fromC(row)));
    },
    tick: () => erpC.tick(),
  };
}
