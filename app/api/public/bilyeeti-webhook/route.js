import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { normalizePhone } from '@/lib/phone';
import { getCustomer } from '@/lib/cleancloud';
import { sendSaleEvent, verifyWebhookSignature } from '@/lib/bilyeeti';

/*
 * Receives bilyeeti's "Outbound webhooks" — specifically customer.created
 * and card.issued, which fire whenever someone joins via bilyeeti's own QR
 * (we never create bilyeeti customers ourselves; see lib/bilyeeti.js).
 *
 * On either event: normalize the phone, upsert a BilyeetiMember, try to
 * match a CleanCloudCustomer by phone. If not matched, mark NOT_FOUND so
 * staff can fix it from the dashboard (e.g. the number differs between
 * CleanCloud and what they typed into bilyeeti).
 *
 * If matched AND this is a brand-new member (their first card), we do NOT
 * push a points delta here — bilyeeti's own "Card check" call
 * (app/api/public/bilyeeti-card-check/route.js) already set their opening
 * balance synchronously while the card was being created. Both events fire
 * for the same signup, so pushing here too double-credits them (confirmed
 * live: a customer with 84 CleanCloud points ended up with 168 on their
 * card). Only an already-existing member (a later card.issued, or a retry)
 * gets a delta push here, for any points earned since their last push.
 *
 * Signed with bilyeeti's *webhook* secret (BILYEETI_WEBHOOK_SECRET) — a
 * different secret than the POS connection's (BILYEETI_API_SECRET), per
 * their docs. Set when the endpoint URL is added in bilyeeti's "Outbound
 * webhooks" tab.
 */

export async function POST(request) {
  const rawBody = await request.text();
  const timestamp = request.headers.get('x-loyal-timestamp');
  const signature = request.headers.get('x-loyal-signature');
  const deliveryId = request.headers.get('x-loyal-delivery');

  const webhookSecret = process.env.BILYEETI_WEBHOOK_SECRET;
  if (!webhookSecret) {
    return NextResponse.json({ ok: false, error: 'NOT_CONFIGURED' }, { status: 500 });
  }

  const valid = verifyWebhookSignature({ secret: webhookSecret, timestamp, rawBody, signature });
  if (!valid) {
    return NextResponse.json({ ok: false, error: 'INVALID_SIGNATURE' }, { status: 401 });
  }

  let payload;
  try {
    payload = JSON.parse(rawBody);
  } catch {
    return NextResponse.json({ ok: false, error: 'BAD_JSON' }, { status: 400 });
  }

  const event = payload?.event;
  if (event !== 'customer.created' && event !== 'card.issued') {
    // Any other event (ledger.posted, balance.changed, etc.) — ack and ignore.
    return NextResponse.json({ ok: true, ignored: true });
  }

  // Dedup by delivery id: bilyeeti retries failed deliveries, and the id
  // stays the same across retries.
  if (deliveryId) {
    const already = await prisma.syncLog.findFirst({ where: { type: 'webhook', message: { contains: deliveryId } } });
    if (already) return NextResponse.json({ ok: true, duplicate: true });
  }

  const customerData = payload?.data?.customer || payload?.data?.card?.customer || null;
  const bilyeetiCustomerId = customerData?.id || payload?.data?.card?.customer_id || null;
  const rawPhone = customerData?.phone || null;
  const name = [customerData?.first_name, customerData?.last_name].filter(Boolean).join(' ') || null;

  const phone = normalizePhone(rawPhone);
  if (!phone) {
    await prisma.syncLog.create({ data: { type: 'webhook', status: 'ERROR', message: `delivery=${deliveryId} no usable phone in payload` } });
    return NextResponse.json({ ok: true, skipped: 'no_phone' });
  }

  const match = await prisma.cleanCloudCustomer.findUnique({ where: { phone } });
  const existingMember = await prisma.bilyeetiMember.findUnique({ where: { phone } });
  const isNewMember = !existingMember;

  const member = await prisma.bilyeetiMember.upsert({
    where: { phone },
    create: {
      phone,
      name,
      bilyeetiCustomerId: bilyeetiCustomerId ? String(bilyeetiCustomerId) : null,
      status: match ? 'MATCHED' : 'NOT_FOUND',
      cleanCloudCustomerId: match?.id || null,
    },
    update: {
      name,
      bilyeetiCustomerId: bilyeetiCustomerId ? String(bilyeetiCustomerId) : undefined,
      status: match ? 'MATCHED' : 'NOT_FOUND',
      cleanCloudCustomerId: match?.id || null,
    },
  });

  let pushed = { ok: false, reason: 'no_match' };
  if (match && isNewMember) {
    // Opening balance for this card was already set by the card_check
    // call — nothing to push here, or we'd double-credit it.
    pushed = { ok: true, reason: 'opening_balance_handled_by_card_check' };
  } else if (match) {
    // The cached `points` field can be stale (e.g. never refreshed since
    // the historical import, which only carried phone/name across) — fetch
    // CleanCloud's live balance before deciding what the delta even is.
    const cleanCloudToken = process.env.CLEANCLOUD_API_TOKEN;
    const live = await getCustomer(cleanCloudToken, match.cleanCloudId);
    const currentPoints = Number(live?.loyaltyPointsAvailable) || 0;
    if (currentPoints !== match.points) {
      await prisma.cleanCloudCustomer.update({ where: { id: match.id }, data: { points: currentPoints } });
    }

    const delta = currentPoints - match.pointsPushed;
    if (delta > 0) {
      pushed = await sendSaleEvent({
        key: process.env.BILYEETI_API_KEY,
        secret: process.env.BILYEETI_API_SECRET,
        idempotencyKey: `cc-loyalty-webhook-${match.cleanCloudId}-${Date.now()}`,
        externalId: match.cleanCloudId,
        deltaPoints: delta,
        phoneE164: `+${phone}`,
      });
      if (pushed.ok) {
        await prisma.cleanCloudCustomer.update({ where: { id: match.id }, data: { pointsPushed: currentPoints } });
        await prisma.bilyeetiMember.update({ where: { id: member.id }, data: { lastPushedAt: new Date() } });
      }
    } else {
      pushed = { ok: true, reason: 'no_delta' };
    }
  }

  await prisma.syncLog.create({
    data: {
      type: 'webhook',
      status: pushed.ok ? 'OK' : 'ERROR',
      message: `delivery=${deliveryId} phone=${phone} matched=${!!match} pushed=${JSON.stringify(pushed).slice(0, 300)}`,
    },
  });

  return NextResponse.json({ ok: true, matched: !!match, pushed: pushed.ok });
}
