import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { requireAuth } from '@/lib/auth';

// A STAFF user's own submitted requests (any status) — always scoped to
// their own employeeId from the token, never a client-supplied one, so a
// staff member can never read a colleague's requests or commission.
// Excludes isWashingOrderEntry logs: those were entered on this employee's
// behalf by a "full access" Viewer (e.g. the Washing Order page), not by
// the staff member themselves — they stay on that Viewer's own report
// (see app/dashboard/washing-order/page.jsx) and are never mixed into a
// staff member's own order history or commission.
export async function GET(request) {
  const auth = requireAuth(request, ['STAFF']);
  if (auth.response) return auth.response;
  const user = auth.user;

  try {
    const logs = await prisma.log.findMany({
      where: { employeeId: user.employeeId, isWashingOrderEntry: false },
      orderBy: { createdAt: 'desc' },
    });

    return NextResponse.json(logs);
  } catch (error) {
    return NextResponse.json({ message: 'A server error occurred', error: error.message }, { status: 500 });
  }
}
