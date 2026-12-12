import type { Paise } from '../types';

/**
 * UPI deep links (v2, scaffolded). On a phone, opening
 *   upi://pay?pa=rahul@okaxis&pn=Rahul&am=450.00&cu=INR&tn=Hisaab%20Goa%20trip
 * launches GPay/PhonePe/Paytm with the payment pre-filled. The same string
 * can be encoded into a QR code for scanning.
 */

export interface UpiPaymentParams {
  /** Payee VPA, e.g. "rahul@okaxis". */
  payeeVpa: string;
  /** Payee display name. */
  payeeName: string;
  amount: Paise;
  /** Optional transaction note (UPI apps truncate long notes; keep it short). */
  note?: string;
}

// handle@psp: handle is letters, digits, dot, dash or underscore; psp starts with a letter.
const VPA_RE = /^[a-zA-Z0-9._-]{2,256}@[a-zA-Z][a-zA-Z0-9.-]{1,63}$/;

export function isValidVpa(vpa: string): boolean {
  return VPA_RE.test(vpa.trim());
}

/** Paise → "450.00". UPI expects rupees with exactly two decimals. */
export function upiAmount(paise: Paise): string {
  return `${Math.floor(paise / 100)}.${String(paise % 100).padStart(2, '0')}`;
}

/**
 * Builds a upi://pay link. Values are percent-encoded with encodeURIComponent
 * (spaces become %20, not "+", which some UPI apps would show literally).
 * The "@" in the VPA is left as-is because a few apps fail on "%40".
 */
export function buildUpiLink({ payeeVpa, payeeName, amount, note }: UpiPaymentParams): string {
  const vpa = payeeVpa.trim();
  if (!isValidVpa(vpa)) throw new Error(`Invalid UPI ID: "${payeeVpa}"`);
  if (!Number.isSafeInteger(amount) || amount <= 0) throw new RangeError('Amount must be a positive number of paise');

  const enc = (s: string) => encodeURIComponent(s);
  const params = [
    `pa=${enc(vpa).replace(/%40/g, '@')}`,
    `pn=${enc(payeeName.trim())}`,
    `am=${upiAmount(amount)}`,
    'cu=INR',
  ];
  if (note?.trim()) params.push(`tn=${enc(note.trim().slice(0, 50))}`);
  return `upi://pay?${params.join('&')}`;
}
