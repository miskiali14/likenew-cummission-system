import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { requireAuth } from '@/lib/auth';

// Read-only audit trail of rejected STAFF requests — a rejection is always
// a DeletedLog row with status: PENDING (see the DELETE handler in
// app/api/logs/[id]/route.js), which an ordinary delete of an
// already-approved order never has. Admin sees every branch/department;
// an Approver only their own, matching their Pending Requests scope.
export async function GET(request) {
  const auth = requireAuth(request, ['ADMIN', 'APPROVER']);
  if (auth.response) return auth.response;
  const { user } = auth;

  try {
    const whereClause = { status: 'PENDING' };
    if (user.role === 'APPROVER') {
      whereClause.branch = user.branch;
      whereClause.department = user.department;
    }

    const rejectedLogs = await prisma.deletedLog.findMany({
      where: whereClause,
      orderBy: { deletedAt: 'desc' },
      take: 300,
    });

    return NextResponse.json(rejectedLogs);
  } catch (error) {
    return NextResponse.json({ message: 'A server error occurred', error: error.message }, { status: 500 });
  }
}
