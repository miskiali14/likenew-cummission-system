import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { requireAuth } from '@/lib/auth';

// Lets a STAFF member check, while typing an Order ID into their own
// submission form (see app/dashboard/my-logs/page.jsx), whether that order
// was already entered before — by them or by someone else in their own
// department/branch (e.g. the order was first ironed by one staff member
// and is now coming back for rework under another). Returns the earliest
// matching log so a resubmission shows who originally handled it, helping
// the staff member decide whether to check "This is a Return".
export async function GET(request) {
  const auth = requireAuth(request, ['STAFF']);
  if (auth.response) return auth.response;
  const user = auth.user;

  try {
    const { searchParams } = new URL(request.url);
    const orderId = Number(searchParams.get('orderId'));
    if (!orderId) {
      return NextResponse.json({ message: 'orderId is required' }, { status: 400 });
    }

    const employee = await prisma.employee.findUnique({ where: { id: user.employeeId } });
    if (!employee) {
      return NextResponse.json({ message: 'Your linked employee record was not found' }, { status: 404 });
    }

    const existing = await prisma.log.findFirst({
      where: { orderId, department: employee.department, branch: employee.branch },
      orderBy: { createdAt: 'asc' },
    });

    if (!existing) {
      return NextResponse.json({ exists: false });
    }

    return NextResponse.json({
      exists: true,
      staffName: existing.staffName,
      date: existing.date,
      quantity: existing.quantity,
      status: existing.status,
      isReturn: existing.isReturn,
      isSameEmployee: existing.employeeId === employee.id,
    });
  } catch (error) {
    return NextResponse.json({ message: 'A server error occurred', error: error.message }, { status: 500 });
  }
}
