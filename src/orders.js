/** Sort orders by due date and mark past-due orders without mutating input. */
export function prepareOrders(orders, now) {
  const dateParts = new Intl.DateTimeFormat('en', {
    timeZone: process.env.TZ_NAME || 'Asia/Jerusalem',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(now);
  const calendarDate = {};
  for (const { type, value } of dateParts) {
    if (type !== 'literal') calendarDate[type] = value;
  }
  const today = `${calendarDate.year}-${calendarDate.month}-${calendarDate.day}`;
  return orders
    .map((order) => ({ ...order, overdue: order.dueDate < today }))
    .sort((a, b) => a.dueDate.localeCompare(b.dueDate));
}
