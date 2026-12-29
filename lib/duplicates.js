// A "full access" Viewer's Washing Order entries (isWashingOrderEntry — see
// app/api/logs/route.js) are a separate, standalone tracking log: they must
// never be grouped/duplicate-matched against any other order, even a
// Sales/QC/STAFF-approved one that happens to share the same orderId/
// department/branch. Note this can't just be "no registrarId" — an
// Approver-approved STAFF request also has no registrarId (the Approver
// stamps their own name instead), but it's a real, commission-earning
// order, not a Washing Order page entry; isWashingOrderEntry is the only
// thing that actually tells the two apart.
//
// A Return (isReturn) is excluded the same way — the same order coming back
// under its original orderId for rework (e.g. a defect found in Ironing) is
// a deliberate, legitimate re-entry, not an accidental double-registration,
// so it must never trip the "Duplicate" warning against the original.
export function duplicateKey(log) {
  return `${log.orderId}|${log.department}|${log.branch}|${log.isWashingOrderEntry ? 'W' : log.isReturn ? 'R' : 'N'}`;
}

// Returns the set of duplicate-key strings (see duplicateKey above) that
// appear more than once in the given logs — the same order legitimately
// passes through both Washing and Ironing, so a duplicate only counts
// within the same department & branch (i.e. someone registered the same
// order twice by mistake).
export function findDuplicateOrderKeys(logsArr) {
  const counts = new Map();
  logsArr.forEach((log) => {
    const key = duplicateKey(log);
    counts.set(key, (counts.get(key) || 0) + 1);
  });
  return new Set([...counts.entries()].filter(([, count]) => count > 1).map(([key]) => key));
}

// When two or more logs share the same duplicate key, only the
// earliest-registered one should earn commission — the later duplicate(s)
// are the same physical order re-logged by mistake, not extra work done.
// A Split Order (isSplitOrder) is excluded entirely — it's shared/split
// across staff, still counted toward quantity/order totals in reports, but
// never earns commission. A Washing Order page entry (isWashingOrderEntry)
// is excluded entirely too: that account has no commission at all, it's a
// plain pieces-per-day counter, not a paid Registrar/Approver-approved
// entry — its totals/quantity still count everywhere else, just never a
// dollar commission. A Return (isReturn) is excluded the same way — it's
// rework on an order already paid out once, so it still counts toward
// quantity/order totals but never earns its own commission. Requires each
// log to have `id` and `createdAt`. Returns the set of log ids whose
// commission should be counted.
export function getCommissionCountedIds(logsArr) {
  const groups = new Map();
  logsArr.forEach((log) => {
    const key = duplicateKey(log);
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(log);
  });

  const countedIds = new Set();
  groups.forEach((group) => {
    const earliest = group.reduce((a, b) => (new Date(a.createdAt) <= new Date(b.createdAt) ? a : b));
    if (!earliest.isSplitOrder && !earliest.isWashingOrderEntry && !earliest.isReturn) countedIds.add(earliest.id);
  });
  return countedIds;
}
