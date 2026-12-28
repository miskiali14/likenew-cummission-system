import bcrypt from 'bcryptjs';
import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { requireAuth } from '@/lib/auth';
import { resolveUserBranch, resolveUserDepartment } from '@/lib/userRoleScoping';

// Update a user — ADMIN only. Body may include `password` (sets a new one
// directly — never sees or recovers the old one; no self-service "forgot
// password" flow exists since the app sends no email/SMS), `branch`/
// `department` (moving someone between branches or switching which
// department an Approver/Supervisor/Viewer/Staff is scoped to), or —
// STAFF only — `employeeId` (re-linking their login to a different
// Employee, which defaults branch/department to match that employee
// unless branch/department are also sent in the same request, in which
// case those explicit values win). Any of these groups can be sent alone
// or together.
export async function PATCH(request, { params }) {
  const auth = requireAuth(request, ['ADMIN']);
  if (auth.response) return auth.response;

  try {
    const { id } = await params;
    const body = await request.json();
    const data = {};
    let employeeBranchDeptUpdate = null;

    if (body.password !== undefined) {
      if (!body.password || body.password.length < 6) {
        return NextResponse.json(
          { message: 'Password must be at least 6 characters' },
          { status: 400 }
        );
      }
      data.password = await bcrypt.hash(body.password, 10);
    }

    if (body.branch !== undefined || body.department !== undefined || body.employeeId !== undefined) {
      const existingUser = await prisma.user.findUnique({ where: { id } });
      if (!existingUser) {
        return NextResponse.json({ message: 'User not found' }, { status: 404 });
      }

      if (existingUser.role === 'STAFF') {
        // Re-linking to a different Employee defaults branch/department to
        // that employee's own — but an explicit branch/department below
        // (sent in the same request) overrides that default. Either way,
        // the Employee record (not the User) is what a STAFF member's own
        // log submissions actually read branch/department from (see
        // app/api/logs/route.js), so it must be kept in sync here or a
        // "moved" staff member keeps submitting under their old branch.
        if (body.employeeId !== undefined) {
          if (!body.employeeId) {
            return NextResponse.json({ message: 'Please select which employee this login belongs to' }, { status: 400 });
          }
          const employee = await prisma.employee.findUnique({ where: { id: body.employeeId } });
          if (!employee) {
            return NextResponse.json({ message: 'Employee not found' }, { status: 404 });
          }
          if (body.employeeId !== existingUser.employeeId) {
            const alreadyLinked = await prisma.user.findUnique({ where: { employeeId: body.employeeId } });
            if (alreadyLinked) {
              return NextResponse.json(
                { message: 'This employee already has a STAFF login' },
                { status: 400 }
              );
            }
          }
          data.employeeId = employee.id;
          data.branch = employee.branch;
          data.department = employee.department;
        }
        if (body.branch !== undefined) {
          if (!['HQ', 'KM5'].includes(body.branch)) {
            return NextResponse.json({ message: 'Please select a valid branch' }, { status: 400 });
          }
          data.branch = body.branch;
        }
        if (body.department !== undefined) {
          if (!['WASHING', 'IRONING'].includes(body.department)) {
            return NextResponse.json({ message: 'Please select a valid department' }, { status: 400 });
          }
          data.department = body.department;
        }

        if (data.branch !== undefined || data.department !== undefined) {
          employeeBranchDeptUpdate = {
            employeeId: data.employeeId || existingUser.employeeId,
            branch: data.branch,
            department: data.department,
          };
        }
      } else {
        // Every other role: employeeId doesn't apply to them at all.
        if (body.employeeId !== undefined) {
          return NextResponse.json({ message: 'Only a STAFF account is linked to an employee' }, { status: 400 });
        }
        if (
          (existingUser.role === 'APPROVER' || existingUser.role === 'SUPERVISOR') &&
          body.department !== undefined &&
          !['WASHING', 'IRONING'].includes(body.department)
        ) {
          return NextResponse.json(
            { message: "Please select which department's requests this account reviews" },
            { status: 400 }
          );
        }
        if (body.branch !== undefined) data.branch = resolveUserBranch(existingUser.role, body.branch);
        if (body.department !== undefined) data.department = resolveUserDepartment(existingUser.role, body.department);
      }
    }

    if (Object.keys(data).length === 0) {
      return NextResponse.json({ message: 'Nothing to update' }, { status: 400 });
    }

    if (employeeBranchDeptUpdate) {
      const { employeeId, branch, department } = employeeBranchDeptUpdate;
      const employeeData = {};
      if (branch !== undefined) employeeData.branch = branch;
      if (department !== undefined) employeeData.department = department;

      await prisma.$transaction([
        prisma.user.update({ where: { id }, data }),
        prisma.employee.update({ where: { id: employeeId }, data: employeeData }),
      ]);
    } else {
      await prisma.user.update({ where: { id }, data });
    }

    return NextResponse.json({ message: 'User updated successfully' });
  } catch (error) {
    console.error('🔥 Error updating user:', error);
    return NextResponse.json(
      { message: 'Failed to update user', error: error.message },
      { status: 500 }
    );
  }
}

// Delete User — ADMIN only
export async function DELETE(request, { params }) {
  const auth = requireAuth(request, ['ADMIN']);
  if (auth.response) return auth.response;

  try {
    const { id } = await params;
    await prisma.user.delete({ where: { id } });
    return NextResponse.json({ message: 'User deleted successfully' });
  } catch (error) {
    console.error('🔥 Error deleting user:', error);
    return NextResponse.json(
      { message: 'An error occurred while deleting the user', error: error.message },
      { status: 500 }
    );
  }
}
