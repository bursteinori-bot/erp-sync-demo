/** Evaluate sync freshness against the two-interval monitoring grace period. */
export function getSyncHealth(lastSync, intervalMinutes, now) {
  const timestamp = lastSync ?? null;
  const lateBy = timestamp === null
    ? null
    : Math.max(0, (now.getTime() - Date.parse(timestamp)) / 60000 - 2 * intervalMinutes);

  return {
    ok: timestamp !== null && lateBy === 0,
    lastSync: timestamp,
    lateBy,
  };
}
