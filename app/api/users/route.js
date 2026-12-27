import bcrypt from 'bcryptjs';
import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { requireAuth } from '@/lib/auth';

// Fetch all Users (ADMIN only)
export async function GET(request) {
  const auth = requireAuth(request, ['ADMIN']);
  if (auth.response) return auth.response;

  try {
    const users = await prisma.user.findMany({
      select: {
        id: true,
        fullName: true,
        email: true,
        role: true,
        branch: true,
        department: true,
        canManageLogs: true,
        employeeId: true,
        employee: { select: { name: true } },
        createdByName: true,
        createdAt: true,
      },
      orderBy: { createdAt: 'desc' },
    });

    return NextResponse.json(users);
  } catch (error) {
    console.error('🔥 Error fetching users:', error);
    return NextResponse.json(
      { message: 'Failed to fetch users', error: error.message },
      { status: 500 }
    );
  }
}

// Create a new User (Sales, Admin, QC) — ADMIN only
export async function POST(request) {
  const auth = requireAuth(request, ['ADMIN']);
  if (auth.response) return auth.response;

  try {
    const { name, email, password, role, branch, department, canManageLogs, employeeId } = await request.json();

    if (!name || !email || !password) {
      return NextResponse.json(
        { message: 'Please fill in the name, email, and password' },
        { status: 400 }
      );
    }

    if (role === 'STAFF' && !employeeId) {
      return NextResponse.json(
        { message: 'Please select which employee this login belongs to' },
        { status: 400 }
      );
    }

    if ((role === 'APPROVER' || role === 'SUPERVISOR') && !['WASHING', 'IRONING'].includes(department)) {
      return NextResponse.json(
        { message: "Please select which department's requests this account reviews" },
        { status: 400 }
      );
    }

    const existingUser = await prisma.user.findUnique({ where: { email } });
    if (existingUser) {
      return NextResponse.json({ message: 'This email is already in use' }, { status: 400 });
    }

    // STAFF's branch/department are whatever their linked Employee's are —
    // not chosen directly, so a staff login can never submit work under a
    // branch/department other than their own.
    let staffEmployee = null;
    if (role === 'STAFF') {
      staffEmployee = await prisma.employee.findUnique({ where: { id: employeeId } });
      if (!staffEmployee) {
        return NextResponse.json({ message: 'Employee not found' }, { status: 404 });
      }
      const alreadyLinked = await prisma.user.findUnique({ where: { employeeId } });
      if (alreadyLinked) {
        return NextResponse.json(
          { message: 'This employee already has a STAFF login' },
          { status: 400 }
        );
      }
    }

    const hashedPassword = await bcrypt.hash(password, 10);

    // A Viewer/Sales/QC's branch can be explicitly "All" (sent from the
    // Branch select when "All Branches" is chosen) to mean null —
    // unscoped, works/sees both KM5 and HQ combined. Every other role
    // always needs one real branch.
    const crossBranchCapableRoles = ['VIEWER', 'SALES', 'QUALITY_CONTROL', 'REPORTS_VIEWER', 'APPROVER'];
    const resolvedBranch =
      role === 'ADMIN'
        ? null
        // A Supervisor always oversees one whole department across both
        // branches — there's no single-branch Supervisor, so branch is
        // never chosen for this role, unlike a cross-branch APPROVER.
        : role === 'SUPERVISOR'
        ? null
        : role === 'STAFF'
        ? staffEmployee.branch
        : crossBranchCapableRoles.includes(role) && (!branch || branch === 'All')
        ? null
        : branch || 'HQ';

    const newUser = await prisma.user.create({
      data: {
        fullName: name,
        email,
        password: hashedPassword,
        role: role || 'SALES',
        branch: resolvedBranch,
        department:
          role === 'VIEWER' && department
            ? department
            : role === 'STAFF'
            ? staffEmployee.department
            : role === 'APPROVER' || role === 'SUPERVISOR'
            ? department
            : null,
        canManageLogs: role === 'VIEWER' ? !!canManageLogs : false,
        employeeId: role === 'STAFF' ? employeeId : null,
        createdByName: auth.user.fullName || null,
      },
      select: {
        id: true,
        fullName: true,
        email: true,
        role: true,
        branch: true,
        department: true,
        canManageLogs: true,
        employeeId: true,
        createdByName: true,
      },
    });

    return NextResponse.json(
      { message: 'User created successfully', user: newUser },
      { status: 201 }
    );
  } catch (error) {
    console.error('🔥 Error creating user:', error);
    return NextResponse.json(
      { message: 'Failed to create user', error: error.message },
      { status: 500 }
    );
  }
}
