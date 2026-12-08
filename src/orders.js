/** Sort orders by due date and mark past-due orders without mutating input. */
export function prepareOrders(orders, now) {
  const today = now.toISOString().slice(0, 10);
  return orders
    .map((order) => ({ ...order, overdue: order.dueDate < today }))
    .sort((a, b) => a.dueDate.localeCompare(b.dueDate));
}
