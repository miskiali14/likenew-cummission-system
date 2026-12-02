import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { normalizePhone } from '@/lib/phone';
import { addCustomer } from '@/lib/cleancloud';

/*
 * Public: given a phone + email, return the matching CleanCloud customer's
 * ID. If no existing customer is cached for that phone, registers a new
 * CleanCloud customer and returns its ID instead.
 *
 * Method: POST  Body: { phone, email, name? }
 *
 * CleanCloud has no live "search by phone/email" endpoint — only
 * getCustomer by ID. So "does this customer already exist" is answered
 * from our own CleanCloudCustomer cache (keyed by phone, built from the
 * historical import + ongoing sync), not a live CleanCloud lookup. A
 * customer created directly in CleanCloud and never yet synced into that
 * cache would not be found here and could be registered again — the same
 * limitation loyalty-lookup already lives with.
 *
 * addCustomer confirmed live (see lib/cleancloud.js): customerTel must be
 * digits only, no "+" — normalizePhone's output format already matches.
 */

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
};

export async function OPTIONS() {
  return new NextResponse(null, { headers: CORS_HEADERS });
}

export async function POST(request) {
  let body;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ ok: false, error: 'BAD_JSON' }, { status: 400, headers: CORS_HEADERS });
  }

  const phone = normalizePhone(body?.phone);
  const email = (body?.email || '').trim() || null;
  const name = (body?.name || '').trim() || null;

  if (!phone) {
    return NextResponse.json({ ok: false, error: 'INVALID_PHONE' }, { status: 400, headers: CORS_HEADERS });
  }
  if (!email) {
    return NextResponse.json({ ok: false, error: 'MISSING_EMAIL' }, { status: 400, headers: CORS_HEADERS });
  }

  const cached = await prisma.cleanCloudCustomer.findUnique({ where: { phone } });
  if (cached) {
    return NextResponse.json(
      { ok: true, found: true, created: false, customerID: cached.cleanCloudId },
      { headers: CORS_HEADERS }
    );
  }

  const token = process.env.CLEANCLOUD_API_TOKEN;
  if (!token) {
    return NextResponse.json({ ok: false, error: 'CLEANCLOUD_API_TOKEN not configured' }, { status: 500, headers: CORS_HEADERS });
  }

  const result = await addCustomer(token, { name, email, phone });
  const newId = result?.Success === 'True' ? result?.CustomerID : null;

  if (!newId) {
    await prisma.syncLog.create({
      data: { type: 'customer_register', status: 'ERROR', message: `phone=${phone} email=${email} response=${JSON.stringify(result)}` },
    });
    return NextResponse.json({ ok: false, error: 'REGISTER_FAILED', detail: result }, { status: 502, headers: CORS_HEADERS });
  }

  await prisma.cleanCloudCustomer.create({
    data: { cleanCloudId: String(newId), phone, name },
  });
  await prisma.syncLog.create({
    data: { type: 'customer_register', status: 'OK', message: `phone=${phone} email=${email} customerID=${newId}` },
  });

  return NextResponse.json(
    { ok: true, found: false, created: true, customerID: String(newId) },
    { headers: CORS_HEADERS }
  );
}
