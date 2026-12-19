import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { requireAuth } from '@/lib/auth';

// Read-only audit trail of every STAFF request ever approved — who approved
// it (assignedBy) and when (approvedAt). A STAFF-approved log is the only
// kind with registrarId null and isWashingOrderEntry false while APPROVED
// (see app/api/logs/route.js / app/api/logs/[id]/approve/route.js) — every
// other creation path either requires a registrar or is the Viewer's
// Washing Order page. Admin only, newest first.
export async function GET(request) {
  const auth = requireAuth(request, ['ADMIN']);
  if (auth.response) return auth.response;

  try {
    const approvals = await prisma.log.findMany({
      where: {
        status: 'APPROVED',
        registrarId: null,
        isWashingOrderEntry: false,
      },
      orderBy: [{ approvedAt: 'desc' }, { createdAt: 'desc' }],
      take: 500,
    });

    return NextResponse.json(approvals);
  } catch (error) {
    return NextResponse.json({ message: 'A server error occurred', error: error.message }, { status: 500 });
  }
}
