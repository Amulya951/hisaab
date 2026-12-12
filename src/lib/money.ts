import type { Paise } from '../types';

// en-IN gives Indian digit grouping: 1,23,45,678
const groupInr = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 });

/** Upper bound for a single amount (₹10 crore), just to reject typos like 1e20. */
export const MAX_PAISE: Paise = 10_00_00_000 * 100;

/**
 * Formats paise as rupees, e.g. 123450 → "₹1,234.50", 120000 → "₹1,200".
 * Paise are only shown when non-zero, which keeps lists clean.
 * Uses integer math only; the value is never converted to a float.
 */
export function formatINR(paise: Paise, opts: { sign?: boolean } = {}): string {
  const abs = Math.abs(paise);
  const rupees = Math.floor(abs / 100);
  const rem = abs % 100;
  const body = rem === 0 ? groupInr.format(rupees) : `${groupInr.format(rupees)}.${String(rem).padStart(2, '0')}`;
  const sign = paise < 0 ? '-' : opts.sign && paise > 0 ? '+' : '';
  return `${sign}₹${body}`;
}

/**
 * Parses user input like "1,234.5", "₹ 99", ".75" into paise.
 * Returns null for anything that is not a non-negative amount with at most
 * 2 decimal places (so "12.345" is rejected rather than silently rounded).
 */
export function parseRupees(input: string): Paise | null {
  const cleaned = input.replace(/[₹,\s]/g, '');
  if (!/^(\d+(\.\d{0,2})?|\.\d{1,2})$/.test(cleaned)) return null;

  const [whole = '', frac = ''] = cleaned.split('.');
  // Parse the two parts separately so no float arithmetic is involved.
  const paise = Number(whole || '0') * 100 + Number((frac + '00').slice(0, 2));
  if (!Number.isSafeInteger(paise) || paise > MAX_PAISE) return null;
  return paise;
}

/** Converts paise back into a plain editable string: 1250 → "12.50", 1200 → "12". */
export function paiseToInput(paise: Paise): string {
  const rupees = Math.floor(paise / 100);
  const rem = paise % 100;
  return rem === 0 ? String(rupees) : `${rupees}.${String(rem).padStart(2, '0')}`;
}
