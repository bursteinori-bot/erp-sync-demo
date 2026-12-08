// The readiness gate: an order goes to the shop floor only when all four checks pass.
export const GATE = [
  ['materialAllocated', 'Raw material'],
  ['fixturesReady', 'Fixtures'],
  ['measuringToolsReady', 'Measuring tools'],
  ['programReady', 'Programming'],
];

export function readiness(order) {
  const missing = GATE.filter(([key]) => !order[key]).map(([, label]) => label);
  return { ready: missing.length === 0, missing };
}
