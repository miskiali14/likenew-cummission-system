import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { requireAuth } from '@/lib/auth';
import { todayStr } from '@/lib/date';

const VALID_CATEGORIES = ['DAMAGED', 'DELAYED', 'LOST', 'QUALITY', 'STAFF', 'OTHER'];

// Customer complaints — Admin, Customer Care, Call Center, and Supervisor
// see every branch; Sales sees and registers complaints for their own
// branch only (Call Center can view/add but not edit, resolve, or delete —
// see [id]).
export async function GET(request) {
  const auth = requireAuth(request, ['ADMIN', 'SALES', 'CUSTOMER_CARE', 'CALL_CENTER', 'CUSTOMER_OPS', 'SUPERVISOR']);
  if (auth.response) return auth.response;
  const user = auth.user;

  try {
    const { searchParams } = new URL(request.url);
    const branchParam = searchParams.get('branch');
    const status = searchParams.get('status');
    const dateFrom = searchParams.get('dateFrom');
    const dateTo = searchParams.get('dateTo');

    const branch = ['ADMIN', 'CUSTOMER_CARE', 'CALL_CENTER', 'CUSTOMER_OPS', 'SUPERVISOR'].includes(user.role)
      ? (branchParam && branchParam !== 'All' ? branchParam : null)
      : user.branch;

    const whereClause = {};
    if (branch) whereClause.branch = branch;
    if (status && status !== 'All') whereClause.status = status;
    if (dateFrom || dateTo) {
      whereClause.date = {};
      if (dateFrom) whereClause.date.gte = dateFrom;
      if (dateTo) whereClause.date.lte = dateTo;
    }

    const complaints = await prisma.complaint.findMany({
      where: whereClause,
      orderBy: { createdAt: 'desc' },
    });

    return NextResponse.json(complaints);
  } catch (error) {
    return NextResponse.json({ message: 'A server error occurred', error: error.message }, { status: 500 });
  }
}

export async function POST(request) {
  const auth = requireAuth(request, ['ADMIN', 'SALES', 'CUSTOMER_CARE', 'CALL_CENTER', 'CUSTOMER_OPS', 'SUPERVISOR']);
  if (auth.response) return auth.response;
  const user = auth.user;

  try {
    const body = await request.json();
    const { customerName, phone, orderId, category, description, date, loggedByName } = body;

    if (!customerName || !description) {
      return NextResponse.json(
        { message: 'Please fill in the customer name and complaint details' },
        { status: 400 }
      );
    }

    // SUPERVISOR has no fixed branch (covers both HQ and KM5), so — like
    // Admin/Customer Care — they pick the branch manually.
    const branch = ['ADMIN', 'CUSTOMER_CARE', 'CALL_CENTER', 'CUSTOMER_OPS', 'SUPERVISOR'].includes(user.role)
      ? (body.branch || user.branch || 'HQ')
      : user.branch;

    const categories = Array.isArray(category) ? category.filter((c) => VALID_CATEGORIES.includes(c)) : [];

    const complaint = await prisma.complaint.create({
      data: {
        branch,
        customerName,
        phone: phone || null,
        orderId: orderId || null,
        category: categories.length > 0 ? categories : ['OTHER'],
        description,
        date: date || todayStr(),
        loggedByName: loggedByName || null,
        createdById: user.id,
        // Lets Customer Care see which department flagged it when a
        // Supervisor is the one logging a Damaged Item spotted in production.
        reportedDepartment: user.role === 'SUPERVISOR' ? user.department : null,
      },
    });

    return NextResponse.json(complaint, { status: 201 });
  } catch (error) {
    return NextResponse.json({ message: 'Failed to save complaint', error: error.message }, { status: 500 });
  }
}
