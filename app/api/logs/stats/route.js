import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { requireAuth } from '@/lib/auth';
import { resolveBranch } from '@/lib/branch';
import { calculateOrderCommission } from '@/lib/commission';
import { getCommissionCountedIds } from '@/lib/duplicates';

// Admin Stats Controller (/api/logs/stats) — ADMIN only
export async function GET(request) {
  const auth = requireAuth(request, ['ADMIN']);
  if (auth.response) return auth.response;

  try {
    const { searchParams } = new URL(request.url);
    const branch = resolveBranch(auth.user, searchParams);
    const dateFrom = searchParams.get('dateFrom');
    const dateTo = searchParams.get('dateTo');

    // A Washing Order entry (see app/dashboard/washing-order/page.jsx) is
    // tracked only on that page's own report — excluded here too so these
    // top-line stats reflect genuine registered/commission-pipeline orders.
    const whereClause = { status: 'APPROVED', isWashingOrderEntry: false };
    if (branch) whereClause.branch = branch;
    if (dateFrom || dateTo) {
      whereClause.date = {};
      if (dateFrom) whereClause.date.gte = dateFrom;
      if (dateTo) whereClause.date.lte = dateTo;
    }

    const [washing, ironing, totalOrders, commissionLogs, dailyGroups] = await Promise.all([
      prisma.log.count({ where: { ...whereClause, department: 'WASHING' } }),
      prisma.log.count({ where: { ...whereClause, department: 'IRONING' } }),
      prisma.log.count({ where: whereClause }),
      prisma.log.findMany({
        where: whereClause,
        select: { id: true, orderId: true, quantity: true, department: true, branch: true, createdAt: true, isSplitOrder: true, isWashingOrderEntry: true },
      }),
      // Per-day Washing/Ironing counts for the Registration Analytics line
      // chart — a cheap grouped aggregate (uses the status/branch/department/
      // date index), not a row-by-row fetch.
      prisma.log.groupBy({ by: ['date', 'department'], where: whereClause, _count: { _all: true } }),
    ]);

    const dailyMap = {};
    for (const g of dailyGroups) {
      if (!dailyMap[g.date]) dailyMap[g.date] = { date: g.date, washing: 0, ironing: 0 };
      dailyMap[g.date][g.department === 'IRONING' ? 'ironing' : 'washing'] = g._count._all;
    }
    const dailyBreakdown = Object.values(dailyMap).sort((a, b) => a.date.localeCompare(b.date));

    // Commission is tiered per-order (flat rate per order, not per piece);
    // rate depends on the order's quantity tier and its department. Duplicate
    // orders (same orderId/department/branch) only pay commission once, on
    // whichever entry was registered first.
    const commissionCountedIds = getCommissionCountedIds(commissionLogs);
    const totalCommission = commissionLogs.reduce(
      (sum, log) => sum + (commissionCountedIds.has(log.id) ? calculateOrderCommission(log.quantity, log.department) : 0),
      0
    );

    return NextResponse.json({ washing, ironing, totalOrders, totalCommission, dailyBreakdown });
  } catch (error) {
    return NextResponse.json({ message: 'A server error occurred', error: error.message }, { status: 500 });
  }
}
