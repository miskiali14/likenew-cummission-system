import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { requireAuth } from '@/lib/auth';

const VALID_STATUSES = ['OPEN', 'IN_PROGRESS', 'RESOLVED'];

// Update a damage report (status, resolution notes) — Admin and Customer
// Care only. Supervisor can see every report but never resolves one —
// that's Customer Care's job.
export async function PATCH(request, { params }) {
  const auth = requireAuth(request, ['ADMIN', 'CUSTOMER_CARE']);
  if (auth.response) return auth.response;
  const user = auth.user;

  try {
    const { id } = await params;
    const existing = await prisma.damageReport.findUnique({ where: { id } });
    if (!existing) {
      return NextResponse.json({ message: 'Damage report not found' }, { status: 404 });
    }

    const body = await request.json();
    const { status, resolutionNotes } = body;

    if (status !== undefined && !VALID_STATUSES.includes(status)) {
      return NextResponse.json({ message: 'Invalid status' }, { status: 400 });
    }

    const report = await prisma.damageReport.update({
      where: { id },
      data: {
        ...(status !== undefined && {
          status,
          resolvedAt: status === 'RESOLVED' ? new Date() : null,
          // Always the actually-logged-in account, never client-supplied —
          // branch/role logins can be shared, but whoever is authenticated
          // right now is the one truly resolving it.
          resolvedByName: status === 'RESOLVED' ? user.fullName : null,
        }),
        ...(resolutionNotes !== undefined && { resolutionNotes: resolutionNotes || null }),
      },
    });

    return NextResponse.json(report);
  } catch (error) {
    return NextResponse.json({ message: 'Failed to update damage report', error: error.message }, { status: 500 });
  }
}

// Delete a damage report — Admin and Customer Care only.
export async function DELETE(request, { params }) {
  const auth = requireAuth(request, ['ADMIN', 'CUSTOMER_CARE']);
  if (auth.response) return auth.response;

  try {
    const { id } = await params;
    const existing = await prisma.damageReport.findUnique({ where: { id } });
    if (!existing) {
      return NextResponse.json({ message: 'Damage report not found' }, { status: 404 });
    }

    await prisma.damageReport.delete({ where: { id } });
    return NextResponse.json({ message: 'Damage report deleted successfully' });
  } catch (error) {
    return NextResponse.json({ message: 'Failed to delete damage report', error: error.message }, { status: 500 });
  }
}
