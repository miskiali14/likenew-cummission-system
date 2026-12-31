import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { requireAuth } from '@/lib/auth';

const VALID_STATUSES = ['OPEN', 'IN_PROGRESS', 'RESOLVED'];

// Update a damage report. Admin/Customer Care can resolve one (status,
// resolution notes) for any report. Supervisor can only correct the
// details (customer name, phone, order ID, branch, department,
// description) of a report they personally logged — resolving stays
// Customer Care's job.
export async function PATCH(request, { params }) {
  const auth = requireAuth(request, ['ADMIN', 'CUSTOMER_CARE', 'SUPERVISOR']);
  if (auth.response) return auth.response;
  const user = auth.user;

  try {
    const { id } = await params;
    const existing = await prisma.damageReport.findUnique({ where: { id } });
    if (!existing) {
      return NextResponse.json({ message: 'Damage report not found' }, { status: 404 });
    }

    if (user.role === 'SUPERVISOR' && existing.createdById !== user.id) {
      return NextResponse.json(
        { message: "You can only edit a damage report you logged yourself" },
        { status: 403 }
      );
    }

    const body = await request.json();
    const { status, resolutionNotes, customerName, phone, orderId, branch, department, description } = body;

    if (user.role === 'SUPERVISOR' && (status !== undefined || resolutionNotes !== undefined)) {
      return NextResponse.json(
        { message: 'Resolving a damage report is Customer Care\u2019s job' },
        { status: 403 }
      );
    }

    if (status !== undefined && !VALID_STATUSES.includes(status)) {
      return NextResponse.json({ message: 'Invalid status' }, { status: 400 });
    }
    if (branch !== undefined && !['HQ', 'KM5'].includes(branch)) {
      return NextResponse.json({ message: 'Invalid branch' }, { status: 400 });
    }
    if (department !== undefined && !['WASHING', 'IRONING'].includes(department)) {
      return NextResponse.json({ message: 'Invalid department' }, { status: 400 });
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
        ...(customerName !== undefined && { customerName }),
        ...(phone !== undefined && { phone: phone || null }),
        ...(orderId !== undefined && { orderId: orderId || null }),
        ...(branch !== undefined && { branch }),
        ...(department !== undefined && { department }),
        ...(description !== undefined && { description }),
      },
    });

    return NextResponse.json(report);
  } catch (error) {
    return NextResponse.json({ message: 'Failed to update damage report', error: error.message }, { status: 500 });
  }
}

// Delete a damage report — Admin/Customer Care can delete any; Supervisor
// can only delete one they personally logged.
export async function DELETE(request, { params }) {
  const auth = requireAuth(request, ['ADMIN', 'CUSTOMER_CARE', 'SUPERVISOR']);
  if (auth.response) return auth.response;
  const user = auth.user;

  try {
    const { id } = await params;
    const existing = await prisma.damageReport.findUnique({ where: { id } });
    if (!existing) {
      return NextResponse.json({ message: 'Damage report not found' }, { status: 404 });
    }

    if (user.role === 'SUPERVISOR' && existing.createdById !== user.id) {
      return NextResponse.json(
        { message: "You can only delete a damage report you logged yourself" },
        { status: 403 }
      );
    }

    await prisma.damageReport.delete({ where: { id } });
    return NextResponse.json({ message: 'Damage report deleted successfully' });
  } catch (error) {
    return NextResponse.json({ message: 'Failed to delete damage report', error: error.message }, { status: 500 });
  }
}
