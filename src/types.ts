/**
 * Money is ALWAYS stored as an integer number of paise (₹1 = 100 paise).
 * Never store rupees as floats: 0.1 + 0.2 !== 0.3, and those errors add up
 * across hundreds of expenses. Convert to rupees only for display.
 */
export type Paise = number;

/** "Me" is a fixed member id present in every group; it can never be removed. */
export const ME_ID = 'me';

export interface Member {
  id: string;
  name: string;
  /**
   * Soft-removed: hidden from new expenses, but kept so old expenses that
   * mention this person still render with their name.
   */
  removed?: boolean;
  /** v2: UPI VPA (e.g. "rahul@okaxis") used to build settle-up payment links. */
  upiId?: string;
}

export interface Group {
  id: string;
  name: string;
  members: Member[];
  createdAt: number;
}

export type SplitMode = 'equal' | 'exact';

export interface Expense {
  kind: 'expense';
  id: string;
  groupId: string;
  description: string;
  /** Total paid, in paise. */
  amount: Paise;
  /** Member id of whoever paid. */
  paidBy: string;
  splitMode: SplitMode;
  /**
   * memberId → that member's share in paise. Members with no share are
   * omitted. Invariant: the values always sum to exactly `amount`.
   */
  shares: Record<string, Paise>;
  createdAt: number;
  /** v2: category id from lib/categories. */
  category?: string;
  /** v2: original foreign-currency amount; `amount` is always the INR value. */
  foreign?: { currency: string; amount: number; rate: number };
}

/** A recorded repayment: `from` handed `amount` to `to`. */
export interface Settlement {
  kind: 'settlement';
  id: string;
  groupId: string;
  from: string;
  to: string;
  amount: Paise;
  createdAt: number;
}

export type Entry = Expense | Settlement;

/** A suggested payment produced by the settlement algorithm. */
export interface Transfer {
  from: string;
  to: string;
  amount: Paise;
}
