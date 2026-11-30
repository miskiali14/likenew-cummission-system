import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { normalizePhone } from '@/lib/phone';
import { getCustomer } from '@/lib/cleancloud';
import { verifyWebhookSignature } from '@/lib/bilyeeti';

/*
 * bilyeeti's "Card Check URL" (POS integrations -> Connections -> Edit).
 * Sent in the background every time a new card is made (e.g. from the
 * join QR), before the card is finalized. The response-mapping feature
 * lets us set the card's *opening points* once, at creation time — which
 * is how a brand-new bilyeeti card ends up showing the customer's real
 * CleanCloud balance immediately, without depending on the (currently
 * broken) /api/public/pos/v1/events push.
 *
 * external_card_number: set to our CleanCloud customer ID when matched,
 * the same value sendSaleEvent() sends as `external_id` for this same
 * customer's sale events (see lib/bilyeeti.js) — one consistent external
 * reference across both integration points, not a physical card number
 * (CleanCloud has no such thing; bilyeeti still assigns its own card
 * number/QR independently of this field).
 *
 * Signed with the *connection* secret (BILYEETI_API_SECRET) — the same
 * one used for sales events — not the outbound-webhook secret.
 *
 * Must respond within 5s or bilyeeti falls back to "keep the bilyeeti
 * number" / no opening balance, so this does one CleanCloud lookup and
 * nothing else.
 */

export async function POST(request) {
  const rawBody = await request.text();
  const timestamp = request.headers.get('x-loyal-timestamp');
  const signature = request.headers.get('x-loyal-signature');
  const deliveryId = request.headers.get('x-loyal-delivery');

  const connectionSecret = process.env.BILYEETI_API_SECRET;
  if (!connectionSecret) {
    return NextResponse.json({ external_card_number: null }, { status: 200 });
  }

  const valid = verifyWebhookSignature({ secret: connectionSecret, timestamp, rawBody, signature });
  if (!valid) {
    return NextResponse.json({ ok: false, error: 'invalid_signature' }, { status: 401 });
  }

  let payload;
  try {
    payload = JSON.parse(rawBody);
  } catch {
    return NextResponse.json({ external_card_number: null }, { status: 200 });
  }

  const rawPhone = payload?.data?.customer?.phone || null;
  const phone = normalizePhone(rawPhone);

  if (!phone) {
    await prisma.syncLog.create({ data: { type: 'card_check', status: 'ERROR', message: `delivery=${deliveryId} no usable phone` } });
    return NextResponse.json({ external_card_number: null });
  }

  const match = await prisma.cleanCloudCustomer.findUnique({ where: { phone } });
  if (!match) {
    await prisma.syncLog.create({ data: { type: 'card_check', status: 'OK', message: `delivery=${deliveryId} phone=${phone} no_match` } });
    return NextResponse.json({ external_card_number: null });
  }

  let points = match.points;
  try {
    const live = await getCustomer(process.env.CLEANCLOUD_API_TOKEN, match.cleanCloudId);
    points = Number(live?.loyaltyPointsAvailable) || 0;
    if (points !== match.points || match.pointsPushed !== points) {
      // Opening points (set here) land directly on the card, outside the
      // sales-event ledger — so pointsPushed must track them too, or a
      // later events push would re-credit this same amount on top.
      await prisma.cleanCloudCustomer.update({ where: { id: match.id }, data: { points, pointsPushed: points } });
    }
  } catch {
    // Live lookup failed (rate limit, network) — fall back to our cached value rather than miss the 5s window.
  }

  await prisma.syncLog.create({
    data: { type: 'card_check', status: 'OK', message: `delivery=${deliveryId} phone=${phone} matched points=${points}` },
  });

  return NextResponse.json({ external_card_number: match.cleanCloudId, points });
}
