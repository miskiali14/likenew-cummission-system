import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { requireAuth } from '@/lib/auth';
import { todayStr } from '@/lib/date';

// Production-side damage reports — separate from Complaint (see schema).
// Supervisor, Admin, and Customer Care can all see every report, any
// branch; only Admin/Customer Care can resolve one (see [id]). Supervisor
// is the only role that logs a new one.
export async function GET(request) {
  const auth = requireAuth(request, ['SUPERVISOR', 'ADMIN', 'CUSTOMER_CARE']);
  if (auth.response) return auth.response;

  try {
    const { searchParams } = new URL(request.url);
    const branchParam = searchParams.get('branch');
    const status = searchParams.get('status');

    const whereClause = {};
    if (branchParam && branchParam !== 'All') whereClause.branch = branchParam;
    if (status && status !== 'All') whereClause.status = status;

    const reports = await prisma.damageReport.findMany({
      where: whereClause,
      orderBy: { createdAt: 'desc' },
    });

    return NextResponse.json(reports);
  } catch (error) {
    return NextResponse.json({ message: 'A server error occurred', error: error.message }, { status: 500 });
  }
}

export async function POST(request) {
  const auth = requireAuth(request, ['SUPERVISOR']);
  if (auth.response) return auth.response;
  const user = auth.user;

  try {
    const body = await request.json();
    const { customerName, phone, orderId, description, branch, department } = body;

    if (!customerName || !description) {
      return NextResponse.json(
        { message: 'Please fill in the customer name and damage details' },
        { status: 400 }
      );
    }
    if (!['HQ', 'KM5'].includes(branch)) {
      return NextResponse.json({ message: 'Please select a branch' }, { status: 400 });
    }
    // Picked explicitly at logging time rather than assumed from the
    // Supervisor's own account — the damaged item may have come from
    // either department regardless of who's reporting it.
    if (!['WASHING', 'IRONING'].includes(department)) {
      return NextResponse.json({ message: 'Please select a department' }, { status: 400 });
    }

    const report = await prisma.damageReport.create({
      data: {
        branch,
        department,
        customerName,
        phone: phone || null,
        orderId: orderId || null,
        description,
        date: todayStr(),
        createdById: user.id,
        createdByName: user.fullName,
      },
    });

    return NextResponse.json(report, { status: 201 });
  } catch (error) {
    return NextResponse.json({ message: 'Failed to save damage report', error: error.message }, { status: 500 });
  }
}
