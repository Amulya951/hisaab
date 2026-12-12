import type { Paise } from '../types';

/**
 * Splits `total` paise equally between `memberIds`.
 *
 * Remainder handling: ₹100 between 3 people cannot be split exactly
 * (10000 / 3 = 3333.33… paise). Everyone gets the floor (3333) and the
 * leftover paise (here 1) go one each to the first members in the list, so
 * the shares always add up to exactly `total`. The UI lists "Me" first, so
 * any odd paisa lands on the person entering the data rather than a friend.
 */
export function splitEqually(total: Paise, memberIds: readonly string[]): Record<string, Paise> {
  if (!Number.isSafeInteger(total) || total < 0) {
    throw new RangeError(`total must be a non-negative integer number of paise, got ${total}`);
  }
  if (memberIds.length === 0) throw new RangeError('Cannot split between zero members');
  if (new Set(memberIds).size !== memberIds.length) throw new RangeError('memberIds must be unique');

  const n = memberIds.length;
  const base = Math.floor(total / n);
  const remainder = total - base * n; // always 0 ≤ remainder < n

  const shares: Record<string, Paise> = {};
  memberIds.forEach((id, i) => {
    shares[id] = base + (i < remainder ? 1 : 0);
  });
  return shares;
}

export interface ExactSplitCheck {
  ok: boolean;
  /** Sum of all entered shares. */
  assigned: Paise;
  /** total − assigned. Positive: still to assign; negative: over-assigned. */
  remaining: Paise;
}

/**
 * Validates an "exact amounts" split: every share must be a non-negative
 * integer, at least one must be positive, and they must sum to `total`.
 */
export function checkExactSplit(total: Paise, shares: Record<string, Paise>): ExactSplitCheck {
  const values = Object.values(shares);
  const assigned = values.reduce((a, b) => a + b, 0);
  const valid = values.every((v) => Number.isSafeInteger(v) && v >= 0) && values.some((v) => v > 0);
  return { ok: valid && total > 0 && assigned === total, assigned, remaining: total - assigned };
}

/** Drops members whose share is 0, so they don't show up as part of the expense. */
export function withoutZeroShares(shares: Record<string, Paise>): Record<string, Paise> {
  return Object.fromEntries(Object.entries(shares).filter(([, v]) => v > 0));
}
