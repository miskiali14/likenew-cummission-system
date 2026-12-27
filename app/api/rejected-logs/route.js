import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { requireAuth } from '@/lib/auth';

// Read-only audit trail of rejected STAFF requests — a rejection is always
// a DeletedLog row with status: PENDING (see the DELETE handler in
// app/api/logs/[id]/route.js), which an ordinary delete of an
// already-approved order never has. Admin sees every branch/department;
// an Approver only their own, matching their Pending Requests scope.
export async function GET(request) {
  const auth = requireAuth(request, ['ADMIN', 'APPROVER', 'SUPERVISOR']);
  if (auth.response) return auth.response;
  const { user } = auth;

  try {
    const { searchParams } = new URL(request.url);
    const dateFrom = searchParams.get('dateFrom') || '';
    const dateTo = searchParams.get('dateTo') || '';

    const whereClause = { status: 'PENDING' };
    if (user.role === 'APPROVER' || user.role === 'SUPERVISOR') {
      // A null branch means a cross-branch Approver or a Supervisor (both
      // KM5 and HQ) — skip the branch filter, same pattern as every other
      // scoped endpoint.
      if (user.branch) whereClause.branch = user.branch;
      whereClause.department = user.department;
    }
    if (dateFrom || dateTo) {
      whereClause.date = {};
      if (dateFrom) whereClause.date.gte = dateFrom;
      if (dateTo) whereClause.date.lte = dateTo;
    }

    const rejectedLogs = await prisma.deletedLog.findMany({
      where: whereClause,
      orderBy: { deletedAt: 'desc' },
      ...(dateFrom || dateTo ? {} : { take: 300 }),
    });

    return NextResponse.json(rejectedLogs);
  } catch (error) {
    return NextResponse.json({ message: 'A server error occurred', error: error.message }, { status: 500 });
  }
}
