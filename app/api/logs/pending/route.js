import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { requireAuth } from '@/lib/auth';
import { resolveBranch } from '@/lib/branch';

// Pending staff requests waiting on approval — APPROVER (one branch + one
// department, same shape as a Sales/QC account, but dedicated solely to
// this), or Admin/Reports Viewer (sees everything, filterable; Reports
// Viewer is read-only here — see app/dashboard/pending-requests/page.jsx).
export async function GET(request) {
  const auth = requireAuth(request, ['ADMIN', 'APPROVER', 'SUPERVISOR', 'REPORTS_VIEWER']);
  if (auth.response) return auth.response;
  const user = auth.user;

  try {
    const { searchParams } = new URL(request.url);
    const branch = resolveBranch(user, searchParams);
    const dateFrom = searchParams.get('dateFrom');
    const dateTo = searchParams.get('dateTo');

    const whereClause = { status: 'PENDING' };
    if (branch) whereClause.branch = branch;
    if (user.role === 'APPROVER' || user.role === 'SUPERVISOR') {
      whereClause.department = user.department;
    }
    // Unfiltered by default — a request stays PENDING (and backlogged here)
    // until it's reviewed, so it should surface regardless of date unless
    // the reviewer narrows it down on purpose.
    if (dateFrom || dateTo) {
      whereClause.date = {};
      if (dateFrom) whereClause.date.gte = dateFrom;
      if (dateTo) whereClause.date.lte = dateTo;
    }

    const logs = await prisma.log.findMany({
      where: whereClause,
      include: { employee: { select: { name: true } } },
      orderBy: { createdAt: 'asc' },
    });

    return NextResponse.json(logs);
  } catch (error) {
    return NextResponse.json({ message: 'A server error occurred', error: error.message }, { status: 500 });
  }
}
