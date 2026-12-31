import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { requireAuth } from '@/lib/auth';

const VALID_CATEGORIES = ['DAMAGED', 'DELAYED', 'LOST', 'QUALITY', 'STAFF', 'OTHER'];

const VALID_RESPONSIBLE_DEPARTMENTS = [
  'SALES_HQ', 'SALES_KM5',
  'WASHING_HQ', 'WASHING_KM5',
  'IRONING_HQ', 'IRONING_KM5',
  'QC_WASHING_HQ', 'QC_WASHING_KM5',
  'QC_IRONING_HQ', 'QC_IRONING_KM5',
  'DELIVERY_HQ', 'DELIVERY_KM5',
];

// Update a complaint (status, resolution notes, details) — Admin, Customer
// Care, Sales, and Call Center can all manage/resolve complaints; if Sales
// or Call Center can't resolve one themselves, they mark it PASSED so
// Customer Care picks it up. Resolving requires saying which team/branch
// was actually responsible for the issue. Supervisor is read-only here —
// they can see every complaint (see GET) but resolving is Customer Care's
// job, not theirs.
export async function PATCH(request, { params }) {
  const auth = requireAuth(request, ['ADMIN', 'CUSTOMER_CARE', 'SALES', 'CALL_CENTER', 'CUSTOMER_OPS']);
  if (auth.response) return auth.response;
  const user = auth.user;

  try {
    const { id } = await params;
    const existing = await prisma.complaint.findUnique({ where: { id } });
    if (!existing) {
      return NextResponse.json({ message: 'Complaint not found' }, { status: 404 });
    }

    const body = await request.json();
    const {
      status, customerName, phone, orderId, category, description, date,
      resolutionNotes, branch, responsibleDepartment, responsibleName, loggedByName,
    } = body;

    // Sales/Call Center can't pass off a complaint they logged themselves —
    // they're expected to handle or resolve those directly.
    if (
      status === 'PASSED' &&
      ['SALES', 'CALL_CENTER'].includes(user.role) &&
      existing.createdById === user.id
    ) {
      return NextResponse.json(
        { message: "You can't pass a complaint you logged yourself — please resolve it directly" },
        { status: 403 }
      );
    }

    const responsibleDepartments = Array.isArray(responsibleDepartment) ? responsibleDepartment : [];
    if (
      status === 'RESOLVED' &&
      (responsibleDepartments.length === 0 || !responsibleDepartments.every((d) => VALID_RESPONSIBLE_DEPARTMENTS.includes(d)))
    ) {
      return NextResponse.json(
        { message: 'Please select who is responsible for this complaint' },
        { status: 400 }
      );
    }

    // Admin and Customer Care may move a complaint between branches.
    const nextBranch = branch !== undefined ? branch : undefined;

    const complaint = await prisma.complaint.update({
      where: { id },
      data: {
        ...(status !== undefined && {
          status,
          resolvedAt: status === 'RESOLVED' ? new Date() : null,
          responsibleDepartment: status === 'RESOLVED' ? responsibleDepartments : [],
          responsibleName: status === 'RESOLVED' ? (responsibleName || null) : null,
          // Always the actually-logged-in account, never client-supplied —
          // branch/role logins can be shared, but whoever is authenticated
          // right now is the one truly resolving it.
          resolvedByName: status === 'RESOLVED' ? user.fullName : null,
        }),
        ...(customerName !== undefined && { customerName }),
        ...(phone !== undefined && { phone: phone || null }),
        ...(orderId !== undefined && { orderId: orderId || null }),
        ...(category !== undefined && {
          category: (() => {
            const categories = Array.isArray(category) ? category.filter((c) => VALID_CATEGORIES.includes(c)) : [];
            return categories.length > 0 ? categories : ['OTHER'];
          })(),
        }),
        ...(description !== undefined && { description }),
        ...(date !== undefined && { date }),
        ...(resolutionNotes !== undefined && { resolutionNotes: resolutionNotes || null }),
        ...(loggedByName !== undefined && { loggedByName: loggedByName || null }),
        ...(nextBranch !== undefined && { branch: nextBranch }),
      },
    });

    return NextResponse.json(complaint);
  } catch (error) {
    return NextResponse.json({ message: 'Failed to update complaint', error: error.message }, { status: 500 });
  }
}

// Delete a complaint — Admin and Customer Care only, any branch.
export async function DELETE(request, { params }) {
  const auth = requireAuth(request, ['ADMIN', 'CUSTOMER_CARE', 'CUSTOMER_OPS']);
  if (auth.response) return auth.response;

  try {
    const { id } = await params;
    const existing = await prisma.complaint.findUnique({ where: { id } });
    if (!existing) {
      return NextResponse.json({ message: 'Complaint not found' }, { status: 404 });
    }

    await prisma.complaint.delete({ where: { id } });
    return NextResponse.json({ message: 'Complaint deleted successfully' });
  } catch (error) {
    return NextResponse.json({ message: 'Failed to delete complaint', error: error.message }, { status: 500 });
  }
}
