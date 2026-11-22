import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { normalizePhone } from '@/lib/phone';
import { getCustomer } from '@/lib/cleancloud';

/*
 * Public, read-only lookup: a customer enters their phone number and sees
 * their current CleanCloud loyaltyPointsAvailable. Nothing is written to
 * CleanCloud or bilyeeti here — this never sends or credits anything, it
 * only displays what CleanCloud already has.
 *
 * Method: GET
 * Query: ?phone=<any format, normalized below>
 */

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
};

export async function OPTIONS() {
  return new NextResponse(null, { headers: CORS_HEADERS });
}

export async function GET(request) {
  const url = new URL(request.url);
  const phone = normalizePhone(url.searchParams.get('phone'));
  if (!phone) {
    return NextResponse.json({ ok: false, error: 'INVALID_PHONE' }, { status: 400, headers: CORS_HEADERS });
  }

  const cached = await prisma.cleanCloudCustomer.findUnique({ where: { phone } });
  if (!cached) {
    return NextResponse.json({ ok: true, found: false }, { headers: CORS_HEADERS });
  }

  const cleanCloudToken = process.env.CLEANCLOUD_API_TOKEN;
  if (!cleanCloudToken) {
    return NextResponse.json({ ok: false, error: 'CLEANCLOUD_API_TOKEN not configured' }, { status: 500, headers: CORS_HEADERS });
  }

  const customer = await getCustomer(cleanCloudToken, cached.cleanCloudId);
  const points = Number(customer?.loyaltyPointsAvailable) || 0;
  const name = customer?.Name || cached.name || null;

  return NextResponse.json({ ok: true, found: true, name, points }, { headers: CORS_HEADERS });
}
