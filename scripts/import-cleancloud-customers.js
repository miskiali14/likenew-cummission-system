// Resumable historical import: walks CleanCloud's signup-date range
// (max 31 days per call) from a stored cursor up to today, upserting each
// customer into CleanCloudCustomer. Safe to re-run or interrupt — the
// cursor (today's progress) is saved after every window, so a re-run
// picks up where it left off instead of starting over.
//
// Run with: node scripts/import-cleancloud-customers.js

import prisma from '../lib/prisma.js';
import { getCustomersByDateRange } from '../lib/cleancloud.js';
import { normalizePhone } from '../lib/phone.js';

const CURSOR_KEY = 'cleancloud_import_cursor';
const DEFAULT_START = 20190101; // YYYYMMDD — before the business's earliest known CleanCloud activity

function toYyyymmdd(date) {
  return Number(
    `${date.getUTCFullYear()}${String(date.getUTCMonth() + 1).padStart(2, '0')}${String(date.getUTCDate()).padStart(2, '0')}`
  );
}

function fromYyyymmdd(n) {
  const s = String(n);
  return new Date(Date.UTC(Number(s.slice(0, 4)), Number(s.slice(4, 6)) - 1, Number(s.slice(6, 8))));
}

function fmt(d) {
  return d.toISOString().slice(0, 10);
}

async function getCursor() {
  const row = await prisma.apiUsageCounter.findUnique({ where: { key: CURSOR_KEY } });
  return row?.count || DEFAULT_START;
}

async function saveCursor(yyyymmdd) {
  await prisma.apiUsageCounter.upsert({
    where: { key: CURSOR_KEY },
    create: { key: CURSOR_KEY, count: yyyymmdd },
    update: { count: yyyymmdd },
  });
}

async function main() {
  const token = process.env.CLEANCLOUD_API_TOKEN;
  if (!token) throw new Error('CLEANCLOUD_API_TOKEN not set');

  const today = new Date();
  let cursor = fromYyyymmdd(await getCursor());
  let totalImported = 0;
  let totalSkippedNoPhone = 0;

  while (cursor < today) {
    const windowEnd = new Date(Math.min(cursor.getTime() + 30 * 24 * 3600 * 1000, today.getTime()));
    const res = await getCustomersByDateRange(token, fmt(cursor), fmt(windowEnd));
    const customers = Array.isArray(res?.Customers) ? res.Customers : [];

    for (const c of customers) {
      const phone = normalizePhone(c.Tel);
      if (!phone) {
        totalSkippedNoPhone++;
        continue;
      }
      await prisma.cleanCloudCustomer.upsert({
        where: { cleanCloudId: String(c.ID) },
        create: {
          cleanCloudId: String(c.ID),
          phone,
          name: c.Name || null,
          points: Number(c.loyaltyPointsAvailable) || 0,
        },
        update: {
          phone,
          name: c.Name || null,
          points: Number(c.loyaltyPointsAvailable) || 0,
        },
      });
      totalImported++;
    }

    cursor = new Date(windowEnd.getTime() + 24 * 3600 * 1000);
    await saveCursor(toYyyymmdd(cursor));
    console.log(`Imported through ${fmt(windowEnd)} — ${customers.length} customers this window (${totalImported} total so far)`);
  }

  await prisma.syncLog.create({
    data: { type: 'import', status: 'OK', message: `Imported ${totalImported} customers, skipped ${totalSkippedNoPhone} with no phone` },
  });
  console.log(`Done. Imported ${totalImported} customers total, skipped ${totalSkippedNoPhone} with no usable phone.`);
}

main()
  .catch(async (e) => {
    await prisma.syncLog.create({ data: { type: 'import', status: 'ERROR', message: String(e) } });
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
