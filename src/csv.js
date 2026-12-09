/** Escape a value for one CSV field. */
function csvField(value) {
  const text = String(value ?? '');
  const safeText = typeof value === 'string' && /^[=+\-@\t\r]/.test(text) ? `'${text}` : text;
  return /[",\r\n]/.test(safeText)
    ? `"${safeText.replaceAll('"', '""')}"`
    : safeText;
}

/** Serialize orders as Excel-friendly UTF-8 CSV. */
export function toCsv(orders) {
  const header = ['order', 'customer', 'part', 'quantity', 'due date', 'ready', 'missing', 'overdue'];
  const rows = orders.map((order) => [
    order.docNum,
    order.customer,
    order.part,
    order.quantity,
    order.dueDate,
    order.ready,
    order.missing.join(', '),
    order.overdue,
  ]);
  return `\uFEFF${[header, ...rows].map((row) => row.map(csvField).join(',')).join('\n')}\n`;
}
