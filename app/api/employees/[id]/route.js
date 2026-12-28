import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { requireAuth } from '@/lib/auth';

// Update Employee (name, branch, department, status) — Admin only
export async function PATCH(request, { params }) {
  const auth = requireAuth(request, ['ADMIN']);
  if (auth.response) return auth.response;

  try {
    const { id } = await params;
    const { name, branch, department, status } = await request.json();

    const employeeData = {
      ...(name !== undefined && { name }),
      ...(branch !== undefined && { branch }),
      ...(department !== undefined && { department }),
      ...(status !== undefined && { status }),
    };

    // A STAFF login's own branch/department is a separate field on User,
    // not derived live from the Employee — see app/api/logs/route.js,
    // which reads the Employee's branch/department when that STAFF member
    // submits a request, but Users Management and auth checks read the
    // User's own fields. Keep them in sync here, mirroring the sync done
    // the other way in app/api/users/[id]/route.js.
    let employee;
    if (branch !== undefined || department !== undefined) {
      const staffUser = await prisma.user.findUnique({ where: { employeeId: id } });
      if (staffUser) {
        const userData = {};
        if (branch !== undefined) userData.branch = branch;
        if (department !== undefined) userData.department = department;
        const [updatedEmployee] = await prisma.$transaction([
          prisma.employee.update({ where: { id }, data: employeeData }),
          prisma.user.update({ where: { id: staffUser.id }, data: userData }),
        ]);
        employee = updatedEmployee;
      }
    }
    if (!employee) {
      employee = await prisma.employee.update({ where: { id }, data: employeeData });
    }

    return NextResponse.json(employee);
  } catch (error) {
    return NextResponse.json(
      { message: 'Failed to update employee', error: error.message },
      { status: 500 }
    );
  }
}

// Delete Employee — Admin only
export async function DELETE(request, { params }) {
  const auth = requireAuth(request, ['ADMIN']);
  if (auth.response) return auth.response;

  try {
    const { id } = await params;
    await prisma.employee.delete({ where: { id } });
    return NextResponse.json({ message: 'Employee deleted successfully' });
  } catch (error) {
    return NextResponse.json(
      { message: 'Failed to delete employee', error: error.message },
      { status: 500 }
    );
  }
}
