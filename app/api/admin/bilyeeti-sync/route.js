import { NextResponse } from 'next/server';
import { requireAuth } from '@/lib/auth';
import prisma from '@/lib/prisma';
import { getCustomer, getUsageThisMonth } from '@/lib/cleancloud';
import { sendSaleEvent } from '@/lib/bilyeeti';

export async function GET(request) {
  const auth = requireAuth(request, ['ADMIN']);
  if (auth.response) return auth.response;

  const [matched, notFound, usage, recentLogs] = await Promise.all([
    prisma.bilyeetiMember.findMany({
      where: { status: 'MATCHED' },
      include: { cleanCloudCustomer: true },
      orderBy: { lastPushedAt: 'desc' },
      take: 200,
    }),
    prisma.bilyeetiMember.findMany({
      where: { status: 'NOT_FOUND' },
      orderBy: { createdAt: 'desc' },
      take: 200,
    }),
    getUsageThisMonth(),
    prisma.syncLog.findMany({
      where: { status: 'ERROR' },
      orderBy: { createdAt: 'desc' },
      take: 20,
    }),
  ]);

  return NextResponse.json({
    ok: true,
    matched: matched.map((m) => ({
      id: m.id,
      phone: m.phone,
      name: m.name,
      points: m.cleanCloudCustomer?.points ?? null,
      pointsPushed: m.cleanCloudCustomer?.pointsPushed ?? null,
      kgRemaining: m.cleanCloudCustomer?.kgRemaining ?? null,
      lastPushedAt: m.lastPushedAt,
    })),
    notFound: notFound.map((m) => ({ id: m.id, phone: m.phone, name: m.name, createdAt: m.createdAt })),
    usage,
    recentLogs,
  });
}

export async function POST(request) {
  const auth = requireAuth(request, ['ADMIN']);
  if (auth.response) return auth.response;

  const body = await request.json().catch(() => ({}));
  const { action, memberId } = body;

  const cleanCloudToken = process.env.CLEANCLOUD_API_TOKEN;
  const bilyeetiKey = process.env.BILYEETI_API_KEY;
  const bilyeetiSecret = process.env.BILYEETI_API_SECRET;

  if (action === 'retry_match') {
    const member = await prisma.bilyeetiMember.findUnique({ where: { id: memberId } });
    if (!member) return NextResponse.json({ ok: false, error: 'MEMBER_NOT_FOUND' }, { status: 404 });

    const match = await prisma.cleanCloudCustomer.findUnique({ where: { phone: member.phone } });
    if (!match) {
      return NextResponse.json({ ok: true, matched: false });
    }

    await prisma.bilyeetiMember.update({
      where: { id: member.id },
      data: { status: 'MATCHED', cleanCloudCustomerId: match.id },
    });

    // Same as the webhook route: the cached `points` can be stale (e.g.
    // never refreshed since the historical import), so refresh live before
    // computing the delta.
    const live = await getCustomer(cleanCloudToken, match.cleanCloudId);
    const currentPoints = Number(live?.loyaltyPointsAvailable) || 0;
    if (currentPoints !== match.points) {
      await prisma.cleanCloudCustomer.update({ where: { id: match.id }, data: { points: currentPoints } });
    }

    const delta = currentPoints - match.pointsPushed;
    let pushed = { ok: true, reason: 'no_delta' };
    if (delta > 0) {
      pushed = await sendSaleEvent({
        key: bilyeetiKey,
        secret: bilyeetiSecret,
        idempotencyKey: `cc-loyalty-retry-${match.cleanCloudId}-${Date.now()}`,
        externalId: match.cleanCloudId,
        deltaPoints: delta,
        phoneE164: `+${member.phone}`,
      });
      if (pushed.ok) {
        await prisma.cleanCloudCustomer.update({ where: { id: match.id }, data: { pointsPushed: currentPoints } });
        await prisma.bilyeetiMember.update({ where: { id: member.id }, data: { lastPushedAt: new Date() } });
      }
    }

    await prisma.syncLog.create({
      data: { type: 'manual_push', status: pushed.ok ? 'OK' : 'ERROR', message: `retry_match member=${member.id} phone=${member.phone} pushed=${JSON.stringify(pushed).slice(0, 300)}` },
    });

    return NextResponse.json({ ok: true, matched: true, pushed: pushed.ok });
  }

  if (action === 'sync_now') {
    const member = await prisma.bilyeetiMember.findUnique({ where: { id: memberId }, include: { cleanCloudCustomer: true } });
    if (!member?.cleanCloudCustomer) {
      return NextResponse.json({ ok: false, error: 'NOT_MATCHED' }, { status: 400 });
    }

    const cc = member.cleanCloudCustomer;
    const live = await getCustomer(cleanCloudToken, cc.cleanCloudId);
    const currentPoints = Number(live?.loyaltyPointsAvailable) || 0;

    const updated = await prisma.cleanCloudCustomer.update({
      where: { id: cc.id },
      data: { points: currentPoints },
    });

    const delta = currentPoints - updated.pointsPushed;
    let pushed = { ok: true, reason: 'no_delta' };
    if (delta > 0) {
      pushed = await sendSaleEvent({
        key: bilyeetiKey,
        secret: bilyeetiSecret,
        idempotencyKey: `cc-loyalty-manual-${cc.cleanCloudId}-${Date.now()}`,
        externalId: cc.cleanCloudId,
        deltaPoints: delta,
        phoneE164: `+${member.phone}`,
      });
      if (pushed.ok) {
        await prisma.cleanCloudCustomer.update({ where: { id: cc.id }, data: { pointsPushed: currentPoints } });
        await prisma.bilyeetiMember.update({ where: { id: member.id }, data: { lastPushedAt: new Date() } });
      }
    }

    await prisma.syncLog.create({
      data: { type: 'manual_push', status: pushed.ok ? 'OK' : 'ERROR', message: `sync_now member=${member.id} phone=${member.phone} points=${currentPoints} delta=${delta} pushed=${JSON.stringify(pushed).slice(0, 300)}` },
    });

    return NextResponse.json({ ok: true, points: currentPoints, delta, pushed: pushed.ok });
  }

  return NextResponse.json({ ok: false, error: 'UNKNOWN_ACTION' }, { status: 400 });
}
