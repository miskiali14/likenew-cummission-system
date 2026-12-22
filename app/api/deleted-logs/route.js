import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { requireAuth } from '@/lib/auth';

// Read-only audit trail of every Log ever deleted (see the DELETE handler
// in app/api/logs/[id]/route.js, which writes one of these right before
// the actual delete) — Admin and Reports Viewer, newest first.
export async function GET(request) {
  const auth = requireAuth(request, ['ADMIN', 'REPORTS_VIEWER']);
  if (auth.response) return auth.response;

  try {
    const deletedLogs = await prisma.deletedLog.findMany({
      orderBy: { deletedAt: 'desc' },
      take: 300,
    });

    return NextResponse.json(deletedLogs);
  } catch (error) {
    return NextResponse.json({ message: 'A server error occurred', error: error.message }, { status: 500 });
  }
}
