import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { requireAuth } from '@/lib/auth';
import { ROLE_DEPARTMENT_MAP } from '@/lib/branch';
import { todayStr } from '@/lib/date';

// Register a new log — Admin, Sales, QC, and a bespoke "full access" Viewer
// (canManageLogs). Sales/QC/that Viewer can only register orders dated
// today; Admin may backdate (e.g. entering missed paperwork).
export async function POST(request) {
  const auth = requireAuth(request, ['ADMIN', 'SALES', 'QUALITY_CONTROL', 'VIEWER']);
  if (auth.response) return auth.response;
  const user = auth.user;

  try {
    if (user.role === 'VIEWER' && !user.canManageLogs) {
      return NextResponse.json({ message: 'You do not have permission to register logs' }, { status: 403 });
    }

    const body = await request.json();
    const { orderId, quantity, shift, durationMinutes, employeeId, registrarId } = body;
    const role = user.role;

    const date = role === 'ADMIN' ? body.date || todayStr() : todayStr();
    // A cross-branch Sales/QC/Viewer user (branch = null, works both KM5
    // and HQ) must say which branch this specific order belongs to;
    // everyone else is locked to their own assigned branch regardless of
    // body.branch.
    const branch = role === 'ADMIN' ? (body.branch || 'HQ') : (user.branch || body.branch);
    // A department-less (both) Viewer must say which department too — a
    // department-scoped Viewer, Sales or QC is locked to theirs.
    const department =
      role === 'ADMIN' ? body.department : role === 'VIEWER' ? (user.department || body.department) : ROLE_DEPARTMENT_MAP[role];
    // Registrars are recorded under the role that normally does this job
    // (Sales for Washing, QC for Ironing) — a write-enabled Viewer is
    // "standing in" for that role, not a role registrars are created under.
    const registrarRole =
      role === 'ADMIN' ? body.registrarRole : role === 'VIEWER' ? (department === 'IRONING' ? 'QUALITY_CONTROL' : 'SALES') : role;

    if (!branch || !['HQ', 'KM5'].includes(branch)) {
      return NextResponse.json({ message: 'Please select a branch (HQ or KM5)' }, { status: 400 });
    }
    if (!department || !['WASHING', 'IRONING'].includes(department)) {
      return NextResponse.json({ message: 'Invalid or undetermined department' }, { status: 400 });
    }
    if (!employeeId) {
      return NextResponse.json({ message: 'Please select an employee' }, { status: 400 });
    }
    if (!registrarId) {
      return NextResponse.json(
        { message: 'Please select who is registering this (Assigned By)' },
        { status: 400 }
      );
    }

    const [employee, registrar] = await Promise.all([
      prisma.employee.findUnique({ where: { id: employeeId } }),
      prisma.registrar.findUnique({ where: { id: registrarId } }),
    ]);

    if (!employee) {
      return NextResponse.json({ message: 'Employee not found' }, { status: 404 });
    }
    if (employee.branch !== branch || employee.department !== department) {
      return NextResponse.json(
        { message: 'This employee does not belong to this branch/department' },
        { status: 400 }
      );
    }
    if (!registrar) {
      return NextResponse.json({ message: 'Registrar not found' }, { status: 404 });
    }
    if (registrar.branch !== branch || registrar.role !== registrarRole) {
      return NextResponse.json(
        { message: 'This registrar does not belong to this branch/role' },
        { status: 400 }
      );
    }

    const newLog = await prisma.log.create({
      data: {
        orderId: Number(orderId),
        quantity: Number(quantity),
        date,
        assignedBy: registrar.name,
        registrarId: registrar.id,
        shift,
        staffName: employee.name,
        employeeId: employee.id,
        durationMinutes:
          durationMinutes === undefined || durationMinutes === null || durationMinutes === ''
            ? null
            : Number(durationMinutes),
        department,
        branch,
      },
    });

    return NextResponse.json(newLog, { status: 201 });
  } catch (error) {
    return NextResponse.json({ message: 'A server error occurred', error: error.message }, { status: 500 });
  }
}
