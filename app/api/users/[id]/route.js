import bcrypt from 'bcryptjs';
import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { requireAuth } from '@/lib/auth';
import { resolveUserBranch, resolveUserDepartment } from '@/lib/userRoleScoping';

// Update a user — ADMIN only. Body may include `password` (sets a new one
// directly — never sees or recovers the old one; no self-service "forgot
// password" flow exists since the app sends no email/SMS) and/or
// `branch`/`department` (moving someone between branches or switching
// which department an Approver/Supervisor/Viewer reviews). Either group
// can be sent alone or together.
export async function PATCH(request, { params }) {
  const auth = requireAuth(request, ['ADMIN']);
  if (auth.response) return auth.response;

  try {
    const { id } = await params;
    const body = await request.json();
    const data = {};

    if (body.password !== undefined) {
      if (!body.password || body.password.length < 6) {
        return NextResponse.json(
          { message: 'Password must be at least 6 characters' },
          { status: 400 }
        );
      }
      data.password = await bcrypt.hash(body.password, 10);
    }

    if (body.branch !== undefined || body.department !== undefined) {
      const existingUser = await prisma.user.findUnique({ where: { id } });
      if (!existingUser) {
        return NextResponse.json({ message: 'User not found' }, { status: 404 });
      }
      // STAFF's branch/department always come from its linked Employee
      // (see app/api/users/route.js POST) — never editable here directly.
      if (existingUser.role === 'STAFF') {
        return NextResponse.json(
          { message: "A STAFF account's branch and department come from its linked employee, not editable here" },
          { status: 400 }
        );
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

    if (Object.keys(data).length === 0) {
      return NextResponse.json({ message: 'Nothing to update' }, { status: 400 });
    }

    await prisma.user.update({ where: { id }, data });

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
