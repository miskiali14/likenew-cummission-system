import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { requireAuth } from '@/lib/auth';

// Approve a STAFF-submitted request — Admin, or the APPROVER who owns that
// branch/department. No Registrar picker — the log's assignedBy is just
// the approver's own logged-in account name. The staff member never enters
// a Duration themselves (see app/api/logs/route.js) — the Approver sets it
// here, required, so it's always filled in before a request can count.
export async function PATCH(request, { params }) {
  const auth = requireAuth(request, ['ADMIN', 'APPROVER', 'SUPERVISOR']);
  if (auth.response) return auth.response;
  const user = auth.user;

  try {
    const { id } = await params;
    const body = await request.json().catch(() => ({}));
    const durationMinutes = Number(body.durationMinutes);

    if (body.durationMinutes === undefined || body.durationMinutes === '' || !Number.isFinite(durationMinutes) || durationMinutes < 0) {
      return NextResponse.json({ message: 'Please enter the duration (minutes)' }, { status: 400 });
    }

    const log = await prisma.log.findUnique({ where: { id } });
    if (!log) {
      return NextResponse.json({ message: 'Request not found' }, { status: 404 });
    }
    if (log.status !== 'PENDING') {
      return NextResponse.json({ message: 'This request has already been reviewed' }, { status: 400 });
    }

    if (user.role === 'APPROVER' || user.role === 'SUPERVISOR') {
      // A null branch means a cross-branch Approver or a Supervisor
      // (reviews both KM5 and HQ for their one department) — skip that
      // match, same pattern as a cross-branch Viewer/Sales/QC.
      if ((user.branch && log.branch !== user.branch) || log.department !== user.department) {
        return NextResponse.json({ message: 'You do not have permission to approve this request' }, { status: 403 });
      }
    }

    const approvedLog = await prisma.log.update({
      where: { id },
      data: {
        status: 'APPROVED',
        registrarId: null,
        assignedBy: user.fullName,
        durationMinutes,
        approvedAt: new Date(),
      },
    });

    return NextResponse.json(approvedLog);
  } catch (error) {
    return NextResponse.json({ message: 'A server error occurred', error: error.message }, { status: 500 });
  }
}
