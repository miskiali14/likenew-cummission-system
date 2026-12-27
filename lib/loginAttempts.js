// In-memory brute-force guard for the login endpoint. Keyed by the
// submitted email (lowercased) — good enough for this single-process
// deployment; attempts reset if the server restarts.
const MAX_ATTEMPTS = 5;
const WINDOW_MS = 15 * 60 * 1000;
const LOCKOUT_MS = 15 * 60 * 1000;

const attempts = new Map();

export function checkLoginLock(email) {
  const key = email.trim().toLowerCase();
  const entry = attempts.get(key);
  if (!entry) return { locked: false };

  if (entry.lockedUntil && Date.now() < entry.lockedUntil) {
    return { locked: true, retryAfterMs: entry.lockedUntil - Date.now() };
  }

  if (Date.now() - entry.firstAttempt > WINDOW_MS) {
    attempts.delete(key);
  }

  return { locked: false };
}

export function recordFailedLogin(email) {
  const key = email.trim().toLowerCase();
  const now = Date.now();
  const entry = attempts.get(key);

  if (!entry || now - entry.firstAttempt > WINDOW_MS) {
    attempts.set(key, { count: 1, firstAttempt: now, lockedUntil: null });
    return;
  }

  entry.count += 1;
  if (entry.count >= MAX_ATTEMPTS) {
    entry.lockedUntil = now + LOCKOUT_MS;
  }
}

export function clearLoginAttempts(email) {
  attempts.delete(email.trim().toLowerCase());
}
