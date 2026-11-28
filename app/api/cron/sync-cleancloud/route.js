import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { getOrders, getCustomer } from '@/lib/cleancloud';
import { sendSaleEvent } from '@/lib/bilyeeti';
import { normalizePhone } from '@/lib/phone';

/*
 * LikeNew — CleanCloud sync (polling)
 * Method: GET
 *
 * CleanCloud's own webhook push turned out to be unreliable (never
 * confirmed firing), and Vercel's Hobby cron only runs once a day — so an
 * external scheduler (GitHub Actions) calls this endpoint every 15-30 min
 * instead. For every order that's reached Completed since the last run:
 *   1) sends the customer a WhatsApp feedback request (1-5).
 *   2) refreshes our CleanCloudCustomer cache (points, etc) so
 *      /api/public/loyalty-lookup stays accurate.
 *   3) if they already have a MATCHED bilyeeti card (found via the
 *      bilyeeti-webhook when they signed up — we never create bilyeeti
 *      customers ourselves, see lib/bilyeeti.js), pushes the points delta.
 *      If they don't have a card yet, there's nothing to push to — the
 *      webhook will handle it whenever they do sign up.
 *
 * Auth: ?secret=<FEEDBACK_API_SECRET>
 * Query: ?windowSeconds=1800 (optional, default 1800 = 30 min lookback —
 *   should comfortably cover the gap between two runs plus some slack)
 */

const COMPLETED_STATUS = '2';

const FEEDBACK_REQUEST = {
  so: (orderId) =>
    `Mahadsanid! Dalabkaaga *${orderId}* waa la dhammeeyay.\n\n` +
    'Sideed u qiimeeyaysaa adeeggan? Jawaab hal number 1-5.\n' +
    '(1 = aad u xun, 5 = aad u fiican)',
};

async function sendWatiMessage(waId, text) {
  const endpoint = process.env.WATI_API_ENDPOINT;
  const token = process.env.WATI_API_TOKEN;
  if (!endpoint || !token) {
    console.error('WATI_API_ENDPOINT / WATI_API_TOKEN not configured');
    return { sent: false, reason: 'not_configured' };
  }
  const rawTok = String(token).replace(/[^\x20-\x7E]/g, '').trim();
  const bare = rawTok.replace(/^bearer\s+/i, '');
  const base = endpoint.replace(/[^\x20-\x7E]/g, '').replace(/\/$/, '');
  const digits = String(waId).replace(/\D/g, '');
  const qs = new URLSearchParams({ messageText: String(text) }).toString();
  const url = `${base}/api/v1/sendSessionMessage/${digits}?${qs}`;

  const attempts = [`Bearer ${bare}`, bare];
  let last = null;
  for (const auth of attempts) {
    try {
      const res = await fetch(url, { method: 'POST', headers: { Authorization: auth, accept: '*/*' } });
      const raw = await res.text();
      let data = null;
      try { data = JSON.parse(raw); } catch { data = raw; }
      if (res.ok && !(data && data.result === false)) return { sent: true, data };
      last = { sent: false, status: res.status, data: String(raw).slice(0, 200) };
      if (res.status !== 401 && res.status !== 403) break;
    } catch (e) {
      last = { sent: false, error: String(e) };
      break;
    }
  }
  return last || { sent: false };
}

// Atomic once-only claim, same pattern as /api/public/bot-session's
// "claim" action — relies on the waId primary key's unique constraint so a
// re-run within the lookback window never double-processes an order.
async function claimOnce(key) {
  try {
    await prisma.botSession.create({ data: { waId: key, awaiting: 'SYNCED' } });
    return true;
  } catch (error) {
    if (error.code === 'P2002') return false;
    throw error;
  }
}

export async function GET(request) {
  const secret = process.env.FEEDBACK_API_SECRET;
  const url = new URL(request.url);
  const givenSecret = url.searchParams.get('secret') || request.headers.get('x-api-secret');
  if (!secret || givenSecret !== secret) {
    return NextResponse.json({ ok: false, error: 'UNAUTHORIZED' }, { status: 401 });
  }

  const cleanCloudToken = process.env.CLEANCLOUD_API_TOKEN;
  if (!cleanCloudToken) {
    return NextResponse.json({ ok: false, error: 'CLEANCLOUD_API_TOKEN not configured' }, { status: 500 });
  }

  const windowSeconds = Number(url.searchParams.get('windowSeconds')) || 1800;

  let ordersData;
  try {
    ordersData = await getOrders(cleanCloudToken, { completed: 1, updatedSecondsAgoFrom: windowSeconds });
  } catch (e) {
    return NextResponse.json({ ok: false, error: 'CLEANCLOUD_FETCH_FAILED', detail: String(e) }, { status: 502 });
  }

  const orders = Array.isArray(ordersData?.Orders) ? ordersData.Orders : [];
  const results = [];

  for (const order of orders) {
    if (String(order.status) !== COMPLETED_STATUS) continue;

    const dedupKey = `cc:${order.id}`;
    const claimed = await claimOnce(dedupKey);
    if (!claimed) {
      results.push({ orderId: order.id, skipped: 'already_processed' });
      continue;
    }

    let customer;
    try {
      customer = await getCustomer(cleanCloudToken, order.customerID);
    } catch (e) {
      results.push({ orderId: order.id, skipped: 'customer_lookup_failed', detail: String(e) });
      continue;
    }

    const phone = normalizePhone(customer?.Tel);
    if (!phone) {
      results.push({ orderId: order.id, skipped: 'no_phone' });
      continue;
    }
    const waId = phone; // same 252XXXXXXXXX form WATI expects

    // 1) WhatsApp feedback request — mark the session so the bot knows the
    // customer's next 1-5 reply is a rating for this order.
    await prisma.botSession.upsert({
      where: { waId },
      create: { waId, awaiting: `FEEDBACK:${order.id}` },
      update: { awaiting: `FEEDBACK:${order.id}` },
    });
    const feedbackSend = await sendWatiMessage(waId, FEEDBACK_REQUEST.so(order.id));

    // 2) Refresh our CleanCloud cache, so a later /check-points lookup for
    // this phone doesn't need to wait on the next full import.
    const currentPoints = Number(customer?.loyaltyPointsAvailable) || 0;
    const name = customer?.Name || null;
    const cached = await prisma.cleanCloudCustomer.upsert({
      where: { cleanCloudId: String(order.customerID) },
      create: { cleanCloudId: String(order.customerID), phone, name, points: currentPoints },
      update: { phone, name, points: currentPoints },
    });

    // 3) Push the delta only if this customer already has a bilyeeti card
    // (found via the webhook when they signed up — we never create one).
    const member = await prisma.bilyeetiMember.findUnique({ where: { phone } });
    let bilyeetiResult = { ok: false, reason: 'no_bilyeeti_card' };
    const delta = currentPoints - cached.pointsPushed;

    if (member?.status === 'MATCHED' && delta > 0) {
      bilyeetiResult = await sendSaleEvent({
        key: process.env.BILYEETI_API_KEY,
        secret: process.env.BILYEETI_API_SECRET,
        idempotencyKey: `cc-loyalty-${order.customerID}-${Date.now()}`,
        externalId: order.customerID,
        deltaPoints: delta,
        phoneE164: `+${phone}`,
      });
      if (bilyeetiResult.ok) {
        await prisma.cleanCloudCustomer.update({ where: { id: cached.id }, data: { pointsPushed: currentPoints } });
        await prisma.bilyeetiMember.update({ where: { id: member.id }, data: { lastPushedAt: new Date() } });
      }
    }

    await prisma.syncLog.create({
      data: {
        type: 'cron_push',
        status: bilyeetiResult.ok || bilyeetiResult.reason ? 'OK' : 'ERROR',
        message: `order=${order.id} phone=${phone} points=${currentPoints} delta=${delta} bilyeeti=${JSON.stringify(bilyeetiResult).slice(0, 300)}`,
      },
    });

    results.push({
      orderId: order.id,
      phone,
      currentPoints,
      delta,
      feedbackSent: feedbackSend.sent,
      bilyeetiSent: bilyeetiResult.ok,
    });
  }

  return NextResponse.json({ ok: true, windowSeconds, fetched: orders.length, processed: results.length, results });
}
