/**
 * Money is ALWAYS stored as an integer number of paise (₹1 = 100 paise).
 * Never store rupees as floats: 0.1 + 0.2 !== 0.3, and those errors add up
 * across hundreds of expenses. Convert to rupees only for display.
 */
export type Paise = number;

/**
 * A person in a group. Expenses refer to people by this `id`, never by
 * account, so you can split with friends before (or without) them joining.
 * When someone joins through a personal invite link, their account `uid` is
 * attached to their existing spot and all past expenses become theirs.
 */
export interface Member {
  id: string;
  /** Name the host typed. Joined members are shown with their profile name instead. */
  name: string;
  /** Firebase account id once this person has joined, otherwise null. */
  uid: string | null;
  /** Soft-removed: hidden from new expenses, kept so history still renders. */
  removed: boolean;
  /** When they left by themselves (absent if the host removed them, or if they're still here). */
  leftAt?: number;
  /** Stable display order (Firestore maps don't keep insertion order). */
  order: number;
  /** v2: UPI VPA (e.g. "rahul@okaxis") used to build settle-up payment links. */
  upiId?: string;
}

export interface Group {
  id: string;
  name: string;
  /** Account that created the group; the only one who can manage it. */
  hostUid: string;
  hostMemberId: string;
  /** Accounts that can see this group (mirrors members[].uid of joined people). */
  memberUids: string[];
  /** Sorted by `order`. */
  members: Member[];
  /** Secret token for the shareable "join this group" link. */
  inviteToken: string;
  createdAt: number;
  updatedAt: number;
  /*
   * Running totals (lib/ledger.ts), updated together with every entry. Groups
   * created before they existed don't have them until the app fills them in
   * once (a "backfill"), so every one is optional.
   */
  /** memberId → net paise (positive: is owed money). Always sums to 0. */
  balances?: Record<string, Paise>;
  /** Entries (expenses + payments) that haven't been removed. */
  entryCount?: number;
  /** memberId → how many of their payments wait to be confirmed (lib/payments.ts). */
  unconfirmed?: Record<string, number>;
  /** Expenses that haven't been removed. */
  expenseCount?: number;
  /** Sum of the amounts of those expenses, in paise. */
  totalSpent?: Paise;
}

export type SplitMode = 'equal' | 'exact';

/** Bookkeeping shared by expenses and payments. Optional so pure lib/ code and tests can omit it. */
interface EntryMeta {
  id: string;
  groupId: string;
  createdAt: number;
  /** Account (uid) that added it. Only they, or the host, may edit/remove it. */
  createdBy?: string;
  updatedAt?: number;
  updatedBy?: string;
  /** Removed entries are kept (soft delete) so nothing silently disappears. */
  deleted?: boolean;
  deletedAt?: number | null;
  deletedBy?: string | null;
  /**
   * Edit counter: 0 when saved, +1 with every edit or removal. The rules
   * accept a change only if it builds on the latest version, so two phones
   * changing the same entry at once can't both apply. Absent on entries saved
   * before it existed (counts as 0).
   */
  rev?: number;
}

export interface Expense extends EntryMeta {
  kind: 'expense';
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
  /** v2: category id from lib/categories. */
  category?: string;
  /** v2: original foreign-currency amount; `amount` is always the INR value. */
  foreign?: { currency: string; amount: number; rate: number };
}

/** A recorded repayment: `from` handed `amount` to `to` (member ids). */
export interface Settlement extends EntryMeta {
  kind: 'settlement';
  from: string;
  to: string;
  amount: Paise;
  /**
   * Account that said the money arrived; null while waiting. Absent on
   * payments from before this existed, which count as confirmed.
   */
  confirmedBy?: string | null;
  confirmedAt?: number | null;
}

export type Entry = Expense | Settlement;

/** A suggested payment produced by the settlement algorithm. */
export interface Transfer {
  from: string;
  to: string;
  amount: Paise;
}

/** Public profile, readable by people you share a group with. Email is never stored here. */
export interface Profile {
  uid: string;
  name: string;
  /** Small inline JPEG data URL, or null. */
  photo: string | null;
}

/** An invite link. Personal links (memberId set) claim one specific person, once. */
export interface Invite {
  token: string;
  groupId: string;
  groupName: string;
  memberId: string | null;
  memberName: string | null;
  createdBy: string;
  createdAt: number;
}
