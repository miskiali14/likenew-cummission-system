import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { requireAuth } from '@/lib/auth';
import { ROLE_DEPARTMENT_MAP } from '@/lib/branch';
import { todayStr } from '@/lib/date';

// Register a new log — Admin, Sales, QC, a bespoke "full access" Viewer
// (canManageLogs), and STAFF (submitting their own request for Sales/QC to
// approve — see the STAFF branch below). Sales/QC/that Viewer can only
// register orders dated today; Admin may backdate (e.g. entering missed
// paperwork).
export async function POST(request) {
  const auth = requireAuth(request, ['ADMIN', 'SALES', 'QUALITY_CONTROL', 'VIEWER', 'STAFF']);
  if (auth.response) return auth.response;
  const user = auth.user;

  try {
    if (user.role === 'VIEWER' && !user.canManageLogs) {
      return NextResponse.json({ message: 'You do not have permission to register logs' }, { status: 403 });
    }

    const body = await request.json();
    const { orderId, quantity, shift, durationMinutes, isSplitOrder } = body;
    const role = user.role;

    // STAFF submits their own request — no Employee/Registrar/branch/
    // department pickers, since all of that is implied by their own
    // account. It starts PENDING: invisible to every report/commission
    // query until a Sales/QC user approves it (see
    // app/api/logs/[id]/approve/route.js).
    if (role === 'STAFF') {
      const employee = await prisma.employee.findUnique({ where: { id: user.employeeId } });
      if (!employee) {
        return NextResponse.json({ message: 'Your linked employee record was not found' }, { status: 404 });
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
          durationMinutes:
            durationMinutes === undefined || durationMinutes === null || durationMinutes === ''
              ? null
              : Number(durationMinutes),
          department: employee.department,
          branch: employee.branch,
          status: 'PENDING',
          isSplitOrder: Boolean(isSplitOrder),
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
      },
    });

    return NextResponse.json(newLog, { status: 201 });
  } catch (error) {
    return NextResponse.json({ message: 'A server error occurred', error: error.message }, { status: 500 });
  }
}
