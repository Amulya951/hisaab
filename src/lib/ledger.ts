import type { Entry, Paise } from '../types';

/**
 * Running totals kept on each group document (groups/{gid}), so the app can
 * show who owes whom, and every group in the switcher, from ONE document read
 * instead of reading the group's whole history.
 *
 * Every expense/payment write updates the entry and these totals together, in
 * one atomic batch, by the exact change it makes (see ledgerDelta). The totals
 * use integer paise only, and the balances always add up to exactly 0.
 */
export interface Ledger {
  /** memberId → net paise (positive: is owed money). Sums to 0. A member with no key is at 0. */
  balances: Record<string, Paise>;
  /** Entries that count (not removed): expenses and payments. */
  entryCount: number;
  /** Expenses that count (payments excluded). */
  expenseCount: number;
  /** Sum of the amounts of the expenses that count. */
  totalSpent: Paise;
}

export type LedgerDelta = Ledger;

/** How one entry moves balances: memberId → paise (non-zero only). Removed entries move nothing. */
export function entryEffect(e: Entry | null | undefined): Record<string, Paise> {
  const out: Record<string, Paise> = {};
  if (!e || e.deleted) return out;
  const add = (id: string, d: Paise) => {
    out[id] = (out[id] ?? 0) + d;
  };
  if (e.kind === 'expense') {
    add(e.paidBy, e.amount);
    for (const [id, share] of Object.entries(e.shares)) add(id, -share);
  } else {
    add(e.from, e.amount);
    add(e.to, -e.amount);
  }
  for (const id of Object.keys(out)) if (out[id] === 0) delete out[id];
  return out;
}

function counts(e: Entry | null | undefined) {
  if (!e || e.deleted) return { entries: 0, expenses: 0, spent: 0 };
  return e.kind === 'expense' ? { entries: 1, expenses: 1, spent: e.amount } : { entries: 1, expenses: 0, spent: 0 };
}

/**
 * The exact change to the ledger when an entry goes from `before` to `after`:
 *   create: (null → entry)   edit: (old → new)   remove: (entry → entry with deleted: true)
 * Only members whose balance actually changes are listed. The balance changes
 * always sum to 0, so applying them keeps the group's total at 0.
 */
export function ledgerDelta(before: Entry | null, after: Entry | null): LedgerDelta {
  const balances: Record<string, Paise> = {};
  for (const [id, v] of Object.entries(entryEffect(after))) balances[id] = (balances[id] ?? 0) + v;
  for (const [id, v] of Object.entries(entryEffect(before))) balances[id] = (balances[id] ?? 0) - v;
  for (const id of Object.keys(balances)) if (balances[id] === 0) delete balances[id];
  const a = counts(after);
  const b = counts(before);
  return {
    balances,
    entryCount: a.entries - b.entries,
    expenseCount: a.expenses - b.expenses,
    totalSpent: a.spent - b.spent,
  };
}

/** True if the delta changes nothing (e.g. an edit of the description only). */
export function isEmptyDelta(d: LedgerDelta): boolean {
  return Object.keys(d.balances).length === 0 && d.entryCount === 0 && d.expenseCount === 0 && d.totalSpent === 0;
}

/** The ledger rebuilt from a complete history (used to upgrade older groups, and in tests). */
export function summarizeLedger(memberIds: readonly string[], entries: readonly Entry[]): Ledger {
  const ledger: Ledger = {
    balances: Object.fromEntries(memberIds.map((id) => [id, 0])),
    entryCount: 0,
    expenseCount: 0,
    totalSpent: 0,
  };
  for (const e of entries) applyDelta(ledger, ledgerDelta(null, e));
  return ledger;
}

/** Adds a delta to a ledger in place (what Firestore's increment() does on the server). Returns it. */
export function applyDelta(ledger: Ledger, d: LedgerDelta): Ledger {
  for (const [id, v] of Object.entries(d.balances)) ledger.balances[id] = (ledger.balances[id] ?? 0) + v;
  ledger.entryCount += d.entryCount;
  ledger.expenseCount += d.expenseCount;
  ledger.totalSpent += d.totalSpent;
  return ledger;
}

/** Every value is a safe integer and they add up to exactly 0. */
export function isZeroSum(balances: Record<string, unknown>): balances is Record<string, Paise> {
  let sum = 0;
  for (const v of Object.values(balances)) {
    if (typeof v !== 'number' || !Number.isSafeInteger(v)) return false;
    sum += v;
  }
  return sum === 0;
}

const isCount = (v: unknown): v is number => typeof v === 'number' && Number.isSafeInteger(v) && v >= 0;

/**
 * The ledger stored on a group document, or null when it has none yet (groups
 * created before running totals existed) or it doesn't hold together. The app
 * then falls back to adding up the loaded history.
 */
export function readLedger(d: {
  balances?: unknown;
  entryCount?: unknown;
  expenseCount?: unknown;
  totalSpent?: unknown;
}): Ledger | null {
  const { balances, entryCount, expenseCount, totalSpent } = d;
  if (typeof balances !== 'object' || balances === null || Array.isArray(balances)) return null;
  if (!isZeroSum(balances as Record<string, unknown>)) return null;
  if (!isCount(entryCount) || !isCount(expenseCount) || !isCount(totalSpent)) return null;
  return { balances: { ...(balances as Record<string, Paise>) }, entryCount, expenseCount, totalSpent };
}
