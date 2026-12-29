import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { requireAuth } from '@/lib/auth';
import { isToday } from '@/lib/date';

// Update an order — Admin can edit any log, any date. A "full access"
// Viewer (canManageLogs), an APPROVER, or a SUPERVISOR can edit any log in
// their own branch/department, any date (an APPROVER's/SUPERVISOR's
// branch/department are always set — or null for a cross-branch
// Supervisor — unlike a Viewer's, which can be null = both). Sales/QC can
// only edit logs in their own branch that were registered today. Any of
// orderId, quantity, shift, employeeId, durationMinutes, isSplitOrder,
// isReturn may be included; only the fields present in the body are
// changed.
export async function PATCH(request, { params }) {
  const auth = requireAuth(request, ['ADMIN', 'SALES', 'QUALITY_CONTROL', 'VIEWER', 'APPROVER', 'SUPERVISOR']);
  if (auth.response) return auth.response;
  const user = auth.user;

  try {
    if (user.role === 'VIEWER' && !user.canManageLogs) {
      return NextResponse.json({ message: 'You do not have permission to modify logs' }, { status: 403 });
    }

    const { id } = await params;
    const body = await request.json();

    const existingLog = await prisma.log.findUnique({ where: { id } });
    if (!existingLog) {
      return NextResponse.json({ message: 'Log not found' }, { status: 404 });
    }
    // A pending STAFF request can be corrected (e.g. a wrong quantity) by
    // Admin or the Approver/Supervisor reviewing it, before they approve or
    // reject it — Sales/QC/Viewer still can't touch it, since they're not
    // part of that review. The branch/department scoping below still
    // applies to an Approver/Supervisor, same as for an already-approved log.
    if (
      existingLog.status === 'PENDING' &&
      user.role !== 'ADMIN' &&
      user.role !== 'APPROVER' &&
      user.role !== 'SUPERVISOR'
    ) {
      return NextResponse.json(
        { message: 'This request is still pending review — approve or reject it instead of editing it' },
        { status: 403 }
      );
    }
    if (user.role === 'VIEWER') {
      // A null branch/department means cross-branch/both-departments — skip
      // that match. Full access, any date (unlike Sales/QC below).
      if (user.branch && existingLog.branch !== user.branch) {
        return NextResponse.json(
          { message: 'You do not have permission to modify this log' },
          { status: 403 }
        );
      }
      if (user.department && existingLog.department !== user.department) {
        return NextResponse.json(
          { message: 'You do not have permission to modify this log' },
          { status: 403 }
        );
      }
    } else if (user.role === 'APPROVER' || user.role === 'SUPERVISOR') {
      // A null branch means a cross-branch Approver or a Supervisor (both
      // KM5 and HQ) — skip that match, same as the Viewer case above.
      if ((user.branch && existingLog.branch !== user.branch) || existingLog.department !== user.department) {
        return NextResponse.json(
          { message: 'You do not have permission to modify this log' },
          { status: 403 }
        );
      }
    } else if (user.role !== 'ADMIN') {
      // A null branch means a cross-branch Sales/QC user (works both KM5 and
      // HQ) — skip the branch match, everyone else is locked to their own.
      if (user.branch && existingLog.branch !== user.branch) {
        return NextResponse.json(
          { message: 'You do not have permission to modify this log' },
          { status: 403 }
        );
      }
      if (!isToday(existingLog.date)) {
        return NextResponse.json(
          { message: 'You can only edit orders registered today' },
          { status: 403 }
        );
      }
    }

    const data = {};
    if (body.orderId !== undefined) data.orderId = Number(body.orderId);
    if (body.quantity !== undefined) data.quantity = Number(body.quantity);
    if (body.shift !== undefined) data.shift = body.shift;
    if (body.durationMinutes !== undefined) {
      data.durationMinutes =
        body.durationMinutes === null || body.durationMinutes === ''
          ? null
          : Number(body.durationMinutes);
    }
    if (body.isSplitOrder !== undefined) data.isSplitOrder = Boolean(body.isSplitOrder);
    if (body.isReturn !== undefined) data.isReturn = Boolean(body.isReturn);

    if (body.employeeId !== undefined && body.employeeId !== existingLog.employeeId) {
      const employee = await prisma.employee.findUnique({ where: { id: body.employeeId } });
      if (!employee) {
        return NextResponse.json({ message: 'Employee not found' }, { status: 404 });
      }
      if (employee.branch !== existingLog.branch || employee.department !== existingLog.department) {
        return NextResponse.json(
          { message: 'This employee does not belong to this order\'s branch/department' },
          { status: 400 }
        );
      }
      data.employeeId = employee.id;
      data.staffName = employee.name;
    }

    const updatedLog = await prisma.log.update({ where: { id }, data });

    return NextResponse.json(updatedLog);
  } catch (error) {
    return NextResponse.json({ message: 'A server error occurred', error: error.message }, { status: 500 });
  }
}

// Delete Log — Admin can delete any log, any date (corrects mistaken
// entries). A "full access" Viewer (canManageLogs) can delete any log in
// their own branch/department (null = both), any date. Sales/QC can only
// delete logs in their own branch that were registered today. APPROVER
// deletes a PENDING request in their own branch/department — this is how
// rejecting a STAFF request works.
export async function DELETE(request, { params }) {
  const auth = requireAuth(request, ['ADMIN', 'SALES', 'QUALITY_CONTROL', 'VIEWER', 'APPROVER', 'SUPERVISOR']);
  if (auth.response) return auth.response;
  const user = auth.user;

  try {
    if (user.role === 'VIEWER' && !user.canManageLogs) {
      return NextResponse.json({ message: 'You do not have permission to delete logs' }, { status: 403 });
    }

    const { id } = await params;

    // A rejection (deleting a PENDING request) includes a reason; an
    // ordinary delete of an already-approved order has no body at all.
    let rejectReason = null;
    try {
      const body = await request.json();
      rejectReason = body?.reason?.trim() || null;
    } catch {
      // no JSON body sent — fine, most deletes don't include one
    }

    const existingLog = await prisma.log.findUnique({ where: { id } });
    if (!existingLog) {
      return NextResponse.json({ message: 'Log not found' }, { status: 404 });
    }

    // Only APPROVER/Admin can reject (delete) a pending request — Sales/QC/
    // Viewer's delete button is for their own already-approved mistakes.
    if (existingLog.status === 'PENDING' && user.role !== 'ADMIN' && user.role !== 'APPROVER' && user.role !== 'SUPERVISOR') {
      return NextResponse.json(
        { message: 'Only an Approver can reject a pending request' },
        { status: 403 }
      );
    }
    // An Approver's/Supervisor's only removal action is rejecting a pending
    // request — deleting an already-approved order is an Admin-only
    // correction now.
    if (existingLog.status !== 'PENDING' && (user.role === 'APPROVER' || user.role === 'SUPERVISOR')) {
      return NextResponse.json(
        { message: 'An Approver can only reject pending requests, not delete an already-approved order' },
        { status: 403 }
      );
    }

    if (user.role === 'APPROVER' || user.role === 'SUPERVISOR') {
      // A null branch means a cross-branch Approver or a Supervisor (both
      // KM5 and HQ) — skip that match, same as the Viewer case below.
      if ((user.branch && existingLog.branch !== user.branch) || existingLog.department !== user.department) {
        return NextResponse.json(
          { message: 'You do not have permission to delete this log' },
          { status: 403 }
        );
      }
    } else if (user.role === 'VIEWER') {
      if (user.branch && existingLog.branch !== user.branch) {
        return NextResponse.json(
          { message: 'You do not have permission to delete this log' },
          { status: 403 }
        );
      }
      if (user.department && existingLog.department !== user.department) {
        return NextResponse.json(
          { message: 'You do not have permission to delete this log' },
          { status: 403 }
        );
      }
    } else if (user.role !== 'ADMIN') {
      if (user.branch && existingLog.branch !== user.branch) {
        return NextResponse.json(
          { message: 'You do not have permission to delete this log' },
          { status: 403 }
        );
      }
      if (!isToday(existingLog.date)) {
        return NextResponse.json(
          { message: 'You can only delete orders registered today' },
          { status: 403 }
        );
      }
    }

    // Snapshot it into DeletedLog before it's gone — nothing is ever just
    // silently removed with no trace of what it was or who removed it.
    await prisma.$transaction([
      prisma.deletedLog.create({
        data: {
          originalLogId: existingLog.id,
          orderId: existingLog.orderId,
          quantity: existingLog.quantity,
          date: existingLog.date,
          shift: existingLog.shift,
          durationMinutes: existingLog.durationMinutes,
          department: existingLog.department,
          branch: existingLog.branch,
          status: existingLog.status,
          isSplitOrder: existingLog.isSplitOrder,
          isReturn: existingLog.isReturn,
          originalStaffName: existingLog.originalStaffName,
          isWashingOrderEntry: existingLog.isWashingOrderEntry,
          assignedBy: existingLog.assignedBy,
          staffName: existingLog.staffName,
          employeeId: existingLog.employeeId,
          registrarId: existingLog.registrarId,
          originalCreatedAt: existingLog.createdAt,
          deletedBy: user.fullName,
          deletedByRole: user.role,
          rejectReason: existingLog.status === 'PENDING' ? rejectReason : null,
        },
      }),
      prisma.log.delete({ where: { id } }),
    ]);

    return NextResponse.json({ message: 'Log deleted successfully' });
  } catch (error) {
    return NextResponse.json({ message: 'A server error occurred', error: error.message }, { status: 500 });
  }
}
