import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { requireAuth } from '@/lib/auth';
import { resolveBranch } from '@/lib/branch';

// Pending staff requests waiting on approval — APPROVER (one branch + one
// department, same shape as a Sales/QC account, but dedicated solely to
// this) or Admin (sees everything, filterable).
export async function GET(request) {
  const auth = requireAuth(request, ['ADMIN', 'APPROVER']);
  if (auth.response) return auth.response;
  const user = auth.user;

  try {
    const { searchParams } = new URL(request.url);
    const branch = resolveBranch(user, searchParams);

    const whereClause = { status: 'PENDING' };
    if (branch) whereClause.branch = branch;
    if (user.role === 'APPROVER') {
      whereClause.department = user.department;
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
