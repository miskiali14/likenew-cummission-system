import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { requireAuth } from '@/lib/auth';
import { ROLE_DEPARTMENT_MAP } from '@/lib/branch';
import { todayStr } from '@/lib/date';

// Register a new log — Admin, a bespoke "full access" Viewer
// (canManageLogs), and STAFF (submitting their own request for an APPROVER
// to review — see the STAFF branch below). That Viewer can only register
// orders dated today; Admin may backdate (e.g. entering missed paperwork).
// Sales/QC no longer register logs directly — now that STAFF accounts
// submit their own requests and an APPROVER reviews them, Sales/QC has no
// remaining need to enter orders themselves.
export async function POST(request) {
  const auth = requireAuth(request, ['ADMIN', 'VIEWER', 'STAFF']);
  if (auth.response) return auth.response;
  const user = auth.user;

  try {
    if (user.role === 'VIEWER' && !user.canManageLogs) {
      return NextResponse.json({ message: 'You do not have permission to register logs' }, { status: 403 });
    }

    const body = await request.json();
    const { orderId, quantity, shift, durationMinutes, isSplitOrder, isReturn } = body;
    const role = user.role;

    // STAFF submits their own request — no Employee/Registrar/branch/
    // department pickers, since all of that is implied by their own
    // account. No Duration either — the Approver sets that in the approve
    // popup (see app/api/logs/[id]/approve/route.js), not the staff member.
    // It starts PENDING: invisible to every report/commission query until a
    // Sales/QC user approves it.
    if (role === 'STAFF') {
      const employee = await prisma.employee.findUnique({ where: { id: user.employeeId } });
      if (!employee) {
        return NextResponse.json({ message: 'Your linked employee record was not found' }, { status: 404 });
      }

      // Block the same staff member from submitting the same order twice —
      // a rejected request is deleted (see DELETE in app/api/logs/[id]/
      // route.js), so it's no longer in this table and can be resubmitted;
      // a still-pending or already-approved one blocks a repeat. Scoped to
      // this employee only, since a split order deliberately reuses the
      // same orderId for a different staff member's own portion. A Return
      // (isReturn) is the one deliberate exception — the same order coming
      // back under its original orderId for rework, so it must be allowed
      // to reuse it even though this employee already has a log for it.
      const existing = isReturn
        ? null
        : await prisma.log.findFirst({
            where: { employeeId: employee.id, orderId: Number(orderId) },
          });
      if (existing) {
        return NextResponse.json(
          {
            message:
              existing.status === 'PENDING'
                ? `You already submitted order #${orderId} — it's still awaiting review.`
                : `You already submitted order #${orderId} — it's already approved.`,
          },
          { status: 400 }
        );
      }

      // A Return names who originally handled this order — the earliest log
      // found for the same orderId/department/branch, which may well be a
      // different staff member (e.g. the order was first ironed by someone
      // else and is now coming back for rework under this employee).
      let originalStaffName = null;
      if (isReturn) {
        const original = await prisma.log.findFirst({
          where: { orderId: Number(orderId), department: employee.department, branch: employee.branch },
          orderBy: { createdAt: 'asc' },
        });
        originalStaffName = original?.staffName || null;
      }

      const newRequest = await prisma.log.create({
        data: {
          orderId: Number(orderId),
          quantity: Number(quantity),
          date: todayStr(),
          assignedBy: '(Pending approval)',
          registrarId: null,
          shift,
          staffName: employee.name,
          employeeId: employee.id,
          durationMinutes: null,
          department: employee.department,
          branch: employee.branch,
          status: 'PENDING',
          isSplitOrder: Boolean(isSplitOrder),
          isReturn: Boolean(isReturn),
          originalStaffName,
        },
      });

      return NextResponse.json(newRequest, { status: 201 });
    }

    const { employeeId, registrarId } = body;

    const date = role === 'ADMIN' ? body.date || todayStr() : todayStr();
    // A cross-branch Sales/QC/Viewer user (branch = null, works both KM5
    // and HQ) must say which branch this specific order belongs to;
    // everyone else is locked to their own assigned branch regardless of
    // body.branch. A Viewer's client derives this from the chosen
    // employee rather than a separate Branch picker — see the simplified
    // Washing Order form.
    const branch = role === 'ADMIN' ? (body.branch || 'HQ') : (user.branch || body.branch);
    // A department-less (both) Viewer must say which department too — a
    // department-scoped Viewer, Sales or QC is locked to theirs.
    const department =
      role === 'ADMIN' ? body.department : role === 'VIEWER' ? (user.department || body.department) : ROLE_DEPARTMENT_MAP[role];

    if (!branch || !['HQ', 'KM5'].includes(branch)) {
      return NextResponse.json({ message: 'Please select a branch (HQ or KM5)' }, { status: 400 });
    }
    if (!department || !['WASHING', 'IRONING'].includes(department)) {
      return NextResponse.json({ message: 'Invalid or undetermined department' }, { status: 400 });
    }
    if (!employeeId) {
      return NextResponse.json({ message: 'Please select an employee' }, { status: 400 });
    }

    const employee = await prisma.employee.findUnique({ where: { id: employeeId } });
    if (!employee) {
      return NextResponse.json({ message: 'Employee not found' }, { status: 404 });
    }
    if (employee.branch !== branch || employee.department !== department) {
      return NextResponse.json(
        { message: 'This employee does not belong to this branch/department' },
        { status: 400 }
      );
    }

    // A "full access" Viewer registers directly under their own account —
    // no separate Registrar/"Assigned By" picker, unlike Sales/QC's shared
    // login (same pattern Approver's own approve action already uses).
    let assignedBy;
    let resolvedRegistrarId;
    if (role === 'VIEWER') {
      assignedBy = user.fullName;
      resolvedRegistrarId = null;
    } else {
      if (!registrarId) {
        return NextResponse.json(
          { message: 'Please select who is registering this (Assigned By)' },
          { status: 400 }
        );
      }
      // Registrars are recorded under the role that normally does this job
      // (Sales for Washing, QC for Ironing).
      const registrarRole = role === 'ADMIN' ? body.registrarRole : role;
      const registrar = await prisma.registrar.findUnique({ where: { id: registrarId } });
      if (!registrar) {
        return NextResponse.json({ message: 'Registrar not found' }, { status: 404 });
      }
      if (registrar.branch !== branch || registrar.role !== registrarRole) {
        return NextResponse.json(
          { message: 'This registrar does not belong to this branch/role' },
          { status: 400 }
        );
      }
      assignedBy = registrar.name;
      resolvedRegistrarId = registrar.id;
    }

    let originalStaffName = null;
    if (isReturn) {
      const original = await prisma.log.findFirst({
        where: { orderId: Number(orderId), department, branch },
        orderBy: { createdAt: 'asc' },
      });
      originalStaffName = original?.staffName || null;
    }

    const newLog = await prisma.log.create({
      data: {
        orderId: Number(orderId),
        quantity: Number(quantity),
        date,
        assignedBy,
        registrarId: resolvedRegistrarId,
        shift: shift || 'SHIFT_1',
        staffName: employee.name,
        employeeId: employee.id,
        durationMinutes:
          durationMinutes === undefined || durationMinutes === null || durationMinutes === ''
            ? null
            : Number(durationMinutes),
        department,
        branch,
        status: 'APPROVED',
        isSplitOrder: Boolean(isSplitOrder),
        isReturn: Boolean(isReturn),
        originalStaffName,
        isWashingOrderEntry: role === 'VIEWER',
      },
    });

    return NextResponse.json(newLog, { status: 201 });
  } catch (error) {
    return NextResponse.json({ message: 'A server error occurred', error: error.message }, { status: 500 });
  }
}
