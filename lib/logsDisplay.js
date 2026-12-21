// Shared display helpers for rendering Log lists / staff reports — used by
// the Sales/QC/Admin dashboard and the Approver's read-only report page.

export const getInitials = (name) => {
  if (!name) return '?';
  const parts = name.trim().split(/\s+/);
  return parts.length === 1
    ? parts[0].slice(0, 2).toUpperCase()
    : (parts[0][0] + parts[1][0]).toUpperCase();
};

// Exports an array of flat objects to a downloaded CSV file.
export const exportToCSV = (filename, rows) => {
  if (!rows || rows.length === 0) return;

  const headers = Object.keys(rows[0]);
  const escapeCell = (value) => {
    const str = String(value ?? '');
    return /[",\n]/.test(str) ? `"${str.replace(/"/g, '""')}"` : str;
  };

  const csvLines = [
    headers.join(','),
    ...rows.map((row) => headers.map((h) => escapeCell(row[h])).join(',')),
  ];

  const blob = new Blob([csvLines.join('\n')], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
};

// Groups a logs array by date (YYYY-MM-DD), newest date first — used for a
// "per day" totals breakdown (total orders / total pieces handled each day)
// over a selected date range.
export const groupLogsByDate = (logsArr) => {
  const map = new Map();
  logsArr.forEach((log) => {
    if (!map.has(log.date)) {
      map.set(log.date, { date: log.date, orders: [] });
    }
    map.get(log.date).orders.push(log);
  });
  return Array.from(map.values()).sort((a, b) => (a.date < b.date ? 1 : -1));
};

// Groups a logs array (already sorted newest-first) by staff member, so a
// staff name isn't repeated on every order row — each group keeps its
// orders together under one name, ordered by that staff's most recent order.
export const groupLogsByStaff = (logsArr) => {
  const map = new Map();
  logsArr.forEach((log) => {
    // A Washing Order entry (see app/dashboard/washing-order/page.jsx) is
    // accountable to the Viewer account that entered it (assignedBy), not
    // the employee who physically did the work — grouping it under the
    // employee's name here would misleadingly show it as that staff
    // member's own submitted/approved work.
    const displayName = log.isWashingOrderEntry ? (log.assignedBy || 'Washing Staff') : log.staffName;
    // Normalized (case/whitespace-insensitive) so accidental duplicate Employee
    // records for the same person (e.g. "hassan nur" vs "Hasan Nur") still merge.
    const key = (displayName || '').trim().toLowerCase();
    if (!map.has(key)) {
      map.set(key, { key, staffName: (displayName || '').trim(), orders: [] });
    }
    map.get(key).orders.push(log);
  });
  return Array.from(map.values());
};
