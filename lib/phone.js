// Normalizes any Somali phone format a customer might type/paste into one
// canonical form: 252XXXXXXXXX (country code + 9-digit local number, no
// leading zero, no +, no spaces/dashes). Used everywhere a phone number is
// the join key between CleanCloud, bilyeeti and our own tables, so every
// source of a phone number must go through this before it's stored or
// compared.
export function normalizePhone(raw) {
  if (!raw) return null;
  const digits = String(raw).replace(/\D/g, '');
  if (!digits) return null;

  // Already has the country code (252 + 9 digits = 12 total).
  if (digits.startsWith('252') && digits.length === 12) {
    return digits;
  }

  // Local format, with or without the leading 0: take the last 9 digits.
  const last9 = digits.slice(-9);
  if (last9.length === 9) {
    return `252${last9}`;
  }

  return null; // not enough digits to be a real Somali number
}
