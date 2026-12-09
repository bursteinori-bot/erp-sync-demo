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

/** Return orders for one exact customer, or all orders when no customer is selected. */
export function filterOrders(orders, customer) {
  return customer ? orders.filter((order) => order.customer === customer) : orders;
}

/** Count blocked, ready, and overdue orders without mutating the input. */
export function summarize(orders) {
  return orders.reduce((summary, order) => {
    if (order.ready) summary.ready += 1;
    else summary.blocked += 1;
    if (order.overdue) summary.overdue += 1;
    return summary;
  }, { blocked: 0, ready: 0, overdue: 0 });
}
