import type { Paise } from '../types';

/**
 * Props for NumberFlow (rolling digits) that draw exactly the text formatINR
 * writes: "₹1,23,456.70", "₹1,200", "-₹50". Same integer split into rupees and
 * paise, and the value goes in as a decimal string, so no float rounding can
 * creep in. moneyFlow.test.ts checks the two agree.
 */
export function inrFlow(paise: Paise, opts: { sign?: boolean } = {}) {
  const abs = Math.abs(paise);
  const rupees = Math.floor(abs / 100);
  const rem = abs % 100;
  const fraction = rem === 0 ? 0 : 2;
  const decimal = rem === 0 ? String(rupees) : `${rupees}.${String(rem).padStart(2, '0')}`;
  return {
    // NumberFlow and Intl take an exact decimal string at runtime; their type says number only.
    value: decimal as unknown as number,
    locales: 'en-IN',
    // Paise only when non-zero, like formatINR; en-IN gives 1,23,456 grouping.
    format: { minimumFractionDigits: fraction, maximumFractionDigits: fraction },
    prefix: `${paise < 0 ? '-' : opts.sign && paise > 0 ? '+' : ''}₹`,
  };
}
