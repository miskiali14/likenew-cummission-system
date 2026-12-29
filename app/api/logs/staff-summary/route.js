import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { requireAuth } from '@/lib/auth';
import { resolveBranch } from '@/lib/branch';
import { todayStr } from '@/lib/date';
import { calculateOrderCommission } from '@/lib/commission';
import { getCommissionCountedIds } from '@/lib/duplicates';

// Staff Summary Controller — Admin, Sales, QC, Viewer, Reports Viewer,
// APPROVER (read-only, their own department). Sales/QC/Viewer/APPROVER can
// all pick a single date or a date range and default to today when none is
// given; Admin and Reports Viewer can also pick a date/range but default to
// full history when none is given.
export async function GET(request) {
  const auth = requireAuth(request, ['ADMIN', 'SALES', 'QUALITY_CONTROL', 'VIEWER', 'REPORTS_VIEWER', 'APPROVER', 'SUPERVISOR']);
  if (auth.response) return auth.response;
  const user = auth.user;
  const defaultsToToday = user.role === 'SALES' || user.role === 'QUALITY_CONTROL' || user.role === 'VIEWER' || user.role === 'APPROVER' || user.role === 'SUPERVISOR';

  try {
    const { searchParams } = new URL(request.url);
    const branch = resolveBranch(user, searchParams);
    // A department-scoped Viewer/Approver/Supervisor is forced to their
    // assigned department, regardless of what the client requests.
    const department =
      (user.role === 'VIEWER' || user.role === 'APPROVER' || user.role === 'SUPERVISOR') && user.department
        ? user.department
        : searchParams.get('department');
    const date = searchParams.get('date');
    const dateFrom = searchParams.get('dateFrom');
    const dateTo = searchParams.get('dateTo');

    // A Washing Order entry (see app/dashboard/washing-order/page.jsx) is
    // tracked only on that page's own report — never in any staff
    // performance/commission summary, since it's a raw piece-count
    // calculator, not a claim that the named employee submitted or earned
    // anything through the normal flow.
    const whereClause = { status: 'APPROVED', isWashingOrderEntry: false };
    if (branch) whereClause.branch = branch;
    if (department && department !== 'All') whereClause.department = department;
    if (dateFrom || dateTo) {
      whereClause.date = {};
      if (dateFrom) whereClause.date.gte = dateFrom;
      if (dateTo) whereClause.date.lte = dateTo;
    } else if (date) {
      whereClause.date = date;
    } else if (defaultsToToday) {
      whereClause.date = todayStr();
    }

    const logs = await prisma.log.findMany({
      where: whereClause,
      select: {
        id: true,
        orderId: true,
        staffName: true,
        employeeId: true,
        employee: { select: { name: true } },
        department: true,
        branch: true,
        quantity: true,
        durationMinutes: true,
        createdAt: true,
        isSplitOrder: true,
        isReturn: true,
        isWashingOrderEntry: true,
      },
    });

    // Duplicate orders (same orderId/department/branch, logged more than
    // once) only earn commission once — on whichever entry was registered
    // first. The later duplicate(s) still count toward items/orders totals,
    // just not commission.
    const commissionCountedIds = getCommissionCountedIds(logs);

    // Group by the linked Employee (the source of truth for their name),
    // not the free-text staffName snapshot on each log — that snapshot can
    // drift over time (typos, spelling variants like "Sakariye Cabdiqaadir"
    // vs "Sakarie Abdikadir" for the same person), which used to split one
    // real employee across multiple rows. Logs from before Employee-linking
    // existed (no employeeId) still fall back to a normalized staffName key.
    const mergedByKey = new Map();
    for (const log of logs) {
      const canonicalName = log.employee?.name || log.staffName.trim();
      const key = log.employeeId
        ? `emp:${log.employeeId}`
        : `name:${log.staffName.trim().toLowerCase()}|${log.department}|${log.branch}`;

      if (!mergedByKey.has(key)) {
        mergedByKey.set(key, {
          staffName: canonicalName,
          department: log.department,
          branch: log.branch,
          totalQuantity: 0,
          totalDuration: 0,
          totalOrdersHandled: 0,
          commissionEarned: 0,
        });
      }

      const row = mergedByKey.get(key);
      row.totalQuantity += log.quantity || 0;
      row.totalDuration += log.durationMinutes || 0;
      row.totalOrdersHandled += 1;
      // Commission is tiered per-order (flat rate per order, not per piece);
      // each order's own quantity picks its tier, and the tier rate depends
      // on the department (Ironing vs Washing). Duplicate orders only pay
      // commission once (see commissionCountedIds above).
      if (commissionCountedIds.has(log.id)) {
        row.commissionEarned += calculateOrderCommission(log.quantity, log.department);
      }
    }

    const formattedSummary = Array.from(mergedByKey.values())
      .map((row) => ({
        staffName: row.staffName,
        department: row.department,
        branch: row.branch,
        totalQuantity: row.totalQuantity,
        totalDuration: row.totalDuration,
        totalOrdersHandled: row.totalOrdersHandled,
        commissionEarned: row.commissionEarned,
      }))
      .sort((a, b) => b.totalQuantity - a.totalQuantity);

    return NextResponse.json(formattedSummary);
  } catch (error) {
    return NextResponse.json({ message: 'A server error occurred', error: error.message }, { status: 500 });
  }
}
