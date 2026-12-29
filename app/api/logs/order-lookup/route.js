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

    // Washing and Ironing log the same physical order under separate rows
    // (see duplicateKey in lib/duplicates.js), so a Washing staff member's
    // own-department lookup above never sees an Ironing entry and vice
    // versa. If the OTHER department already flagged this orderId as a
    // Return (e.g. Ironing found a defect and reworked it), surface that
    // too — so the other side isn't left unaware just because they have no
    // log of their own for it yet.
    const otherDepartment = employee.department === 'IRONING' ? 'WASHING' : 'IRONING';
    const crossDeptReturn = await prisma.log.findFirst({
      where: { orderId, branch: employee.branch, department: otherDepartment, isReturn: true },
      orderBy: { createdAt: 'desc' },
    });

    if (!existing && !crossDeptReturn) {
      return NextResponse.json({ exists: false });
    }

    return NextResponse.json({
      exists: Boolean(existing),
      staffName: existing?.staffName,
      date: existing?.date,
      quantity: existing?.quantity,
      status: existing?.status,
      isReturn: existing?.isReturn,
      isSameEmployee: existing ? existing.employeeId === employee.id : false,
      crossDepartmentReturn: crossDeptReturn
        ? { department: otherDepartment, staffName: crossDeptReturn.staffName, date: crossDeptReturn.date }
        : null,
    });
  } catch (error) {
    return NextResponse.json({ message: 'A server error occurred', error: error.message }, { status: 500 });
  }
}
