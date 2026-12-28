import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { requireAuth } from '@/lib/auth';
import { resolveBranch } from '@/lib/branch';

// Read-only audit trail of every STAFF request ever approved — who approved
// it (assignedBy) and when (approvedAt). A STAFF-approved log is the only
// kind with registrarId null and isWashingOrderEntry false while APPROVED
// (see app/api/logs/route.js / app/api/logs/[id]/approve/route.js) — every
// other creation path either requires a registrar or is the Viewer's
// Washing Order page. Admin and Reports Viewer, newest first.
//
// `dateFrom`/`dateTo` (optional, on the log's own `date`) are applied here
// in the DB query rather than client-side — most approvals predate the
// `approvedAt` column and sit at `null`, and Postgres sorts NULLs FIRST on
// a `desc` order by default, so a plain `take` cap was silently filled with
// old untracked rows and recent real approvals never made it into the
// response at all. `nulls: 'last'` fixes that for the no-date-filter view;
// filtering by `date` in the query (uncapped) is what actually makes any
// chosen date reliable regardless of how many approvals exist overall.
export async function GET(request) {
  const auth = requireAuth(request, ['ADMIN', 'REPORTS_VIEWER', 'SUPERVISOR']);
  if (auth.response) return auth.response;
  const { user } = auth;

  try {
    const { searchParams } = new URL(request.url);
    const dateFrom = searchParams.get('dateFrom') || '';
    const dateTo = searchParams.get('dateTo') || '';

    const where = {
      status: 'APPROVED',
      registrarId: null,
      isWashingOrderEntry: false,
    };
    // A Supervisor oversees exactly one department, forced regardless of
    // anything the client sends. Branch is either locked to the one they
    // were scoped to, or — if they're unscoped (both branches) — filterable
    // on demand via resolveBranch, same as Admin/Reports Viewer below.
    if (user.role === 'SUPERVISOR') where.department = user.department;
    const branch = resolveBranch(user, searchParams);
    if (branch) where.branch = branch;
    if (dateFrom || dateTo) {
      where.date = {};
      if (dateFrom) where.date.gte = dateFrom;
      if (dateTo) where.date.lte = dateTo;
    }

    const approvals = await prisma.log.findMany({
      where,
      orderBy: [{ approvedAt: { sort: 'desc', nulls: 'last' } }, { createdAt: 'desc' }],
      ...(dateFrom || dateTo ? {} : { take: 500 }),
    });

    return NextResponse.json(approvals);
  } catch (error) {
    return NextResponse.json({ message: 'A server error occurred', error: error.message }, { status: 500 });
  }
}
