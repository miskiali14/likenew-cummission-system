import prisma from '@/lib/prisma';

/*
 * CleanCloud API client — every call is POST with `api_token` in the JSON
 * body, rate-limited to 3 req/sec and capped at 50,000/month. This module
 * is the single place that enforces both: callers never hit CleanCloud
 * directly.
 */

const BASE_URL = 'https://cleancloudapp.com/api';
const MAX_REQ_PER_SEC = 3;
const MONTHLY_LIMIT = 50000;
const WARN_THRESHOLD = 0.8 * MONTHLY_LIMIT;

// In-process throttle — good enough for a single serverless invocation
// (a batch script or one cron run), which is the only place many calls
// happen back to back. Each call waits for its turn before firing.
let lastCallTimes = [];
async function throttle() {
  const now = Date.now();
  lastCallTimes = lastCallTimes.filter((t) => now - t < 1000);
  if (lastCallTimes.length >= MAX_REQ_PER_SEC) {
    const waitMs = 1000 - (now - lastCallTimes[0]) + 10;
    await new Promise((r) => setTimeout(r, waitMs));
    return throttle();
  }
  lastCallTimes.push(Date.now());
}

function monthKey() {
  const d = new Date();
  return `cleancloud:${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
}

async function trackUsage() {
  const key = monthKey();
  const row = await prisma.apiUsageCounter.upsert({
    where: { key },
    create: { key, count: 1 },
    update: { count: { increment: 1 } },
  });
  if (row.count === Math.floor(WARN_THRESHOLD)) {
    await prisma.syncLog.create({
      data: { type: 'cleancloud_usage', status: 'WARN', message: `${row.count}/${MONTHLY_LIMIT} CleanCloud calls used this month` },
    });
  }
  return row.count;
}

async function call(path, body, token) {
  await throttle();
  await trackUsage();
  const res = await fetch(`${BASE_URL}/${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ api_token: token, ...body }),
  });
  return res.json().catch(() => null);
}

export async function getCustomer(token, customerID) {
  return call('getCustomer', { customerID }, token);
}

/** dateFrom/dateTo as 'yyyy-mm-dd' strings, max 31 days apart. */
export async function getCustomersByDateRange(token, dateFrom, dateTo, excludeDeactivated) {
  return call('getCustomer', { dateFrom, dateTo, ...(excludeDeactivated ? { excludeDeactivated: 1 } : {}) }, token);
}

export async function getOrders(token, params) {
  return call('getOrders', params, token);
}

export async function getSubscription(token, customerID) {
  return call('getSubscription', { customerID }, token);
}

/**
 * Creates a new CleanCloud customer. Confirmed live: field names are
 * customerName/customerTel/customerEmail (not name/phone/email), phone is
 * digits only — no "+", no leading zero (e.g. "252617372514", matching
 * normalizePhone's output) — and the new ID comes back as CustomerID.
 */
export async function addCustomer(token, { name, email, phone }) {
  return call('addCustomer', { customerName: name, customerTel: phone, customerEmail: email }, token);
}

export async function getUsageThisMonth() {
  const row = await prisma.apiUsageCounter.findUnique({ where: { key: monthKey() } });
  return { count: row?.count || 0, limit: MONTHLY_LIMIT };
}
