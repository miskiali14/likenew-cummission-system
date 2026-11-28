import crypto from 'crypto';

/*
 * bilyeeti POS sales-event push — credits points onto an existing member's
 * card. This module deliberately does NOT include a "register/create
 * customer" call — customers are created on bilyeeti's own side (they
 * scan bilyeeti's QR and sign up there); we only ever push points onto an
 * existing member, found via their outbound webhook (see
 * app/api/public/bilyeeti-webhook/route.js).
 */

// Base URL per bilyeeti's own docs is bilyeeti.com — bilyeeti.so is only
// the customer-facing shortlink domain (QR/card pages), not the API.
//
// The docs call this path `/api/public/pos/v1/events`, but every request
// there returns a raw framework 404 ({"exc_type":"DoesNotExistError"}),
// signature valid or not — that route doesn't actually exist. The real
// one follows the same pattern as every other working endpoint here
// (balance, card_number): confirmed live with a 0-amount diagnostic call
// that returned a proper {"ok":true,...,"reason":"below_threshold"}.
const BILYEETI_EVENTS_URL = 'https://bilyeeti.com/api/method/bilyeeti_backend.api.pos_ingest.events';

function sign(secret, timestamp, rawBody) {
  return crypto.createHmac('sha256', secret).update(`${timestamp}.${rawBody}`).digest('hex');
}

/**
 * Sends a "sale" event crediting `deltaPoints` to the member identified by
 * `phoneE164` (e.g. "+252617372514"). Returns { ok, status, data }.
 */
export async function sendSaleEvent({ key, secret, idempotencyKey, externalId, deltaPoints, phoneE164 }) {
  if (!key || !secret) return { ok: false, reason: 'not_configured' };

  const ts = Math.floor(Date.now() / 1000).toString();
  const body = JSON.stringify({
    event: 'sale',
    idempotency_key: idempotencyKey,
    external_id: String(externalId),
    amount: Number(deltaPoints),
    phone: phoneE164,
    // No `program`: the "Likenew CleanCloud" connection already has a
    // default program ("Likenew Rewards"), and bilyeeti's own test-event
    // tool (which succeeds) doesn't send one either. Sending an explicit
    // but stale/wrong program id is what caused the 404 DoesNotExistError.
  });
  const sig = sign(secret, ts, body);

  try {
    const res = await fetch(BILYEETI_EVENTS_URL, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-loyal-key': key,
        'x-loyal-timestamp': ts,
        'x-loyal-signature': sig,
      },
      body,
    });
    const data = await res.json().catch(() => null);
    return { ok: res.ok, status: res.status, data };
  } catch (e) {
    return { ok: false, error: String(e) };
  }
}

/**
 * Verifies an inbound webhook delivery's x-loyal-signature using the
 * *webhook* secret (bilyeeti docs: a different secret than the POS
 * connection's, generated when the endpoint URL is added in their
 * "Outbound webhooks" tab). `timestamp` and `rawBody` must be exactly what
 * was received — verify against the raw request text, not a re-stringified
 * object, or the signature will never match.
 */
export function verifyWebhookSignature({ secret, timestamp, rawBody, signature }) {
  if (!secret || !timestamp || !signature) return false;
  // Reject requests older than 5 minutes, matching bilyeeti's own rule.
  const age = Math.abs(Date.now() / 1000 - Number(timestamp));
  if (!Number.isFinite(age) || age > 300) return false;
  const expected = sign(secret, timestamp, rawBody);
  // Constant-time compare to avoid a timing side-channel.
  const a = Buffer.from(expected, 'hex');
  const b = Buffer.from(String(signature), 'hex');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}
