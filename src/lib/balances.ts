import type { Entry, Paise } from '../types';

/**
 * Net balance per member, in paise.
 *   positive → the group owes them money (they should get it back)
 *   negative → they owe the group
 * The values always sum to 0, because every rupee paid is owed by someone.
 *
 * - Expense: the payer is credited the full amount; each person is debited their share.
 * - Settlement (A pays B): A's debt shrinks (+amount) and B is owed less (−amount).
 */
export function computeBalances(memberIds: readonly string[], entries: readonly Entry[]): Record<string, Paise> {
  const bal: Record<string, Paise> = Object.fromEntries(memberIds.map((id) => [id, 0]));
  const add = (id: string, delta: Paise) => {
    bal[id] = (bal[id] ?? 0) + delta;
  };

  for (const e of entries) {
    if (e.deleted) continue; // removed entries stay in history but no longer count
    if (e.kind === 'expense') {
      add(e.paidBy, e.amount);
      for (const [id, share] of Object.entries(e.shares)) add(id, -share);
    } else {
      add(e.from, e.amount);
      add(e.to, -e.amount);
    }
  }
  return bal;
}

/** Sum of all expense amounts (settlements are not spending; removed entries don't count). */
export function totalSpent(entries: readonly Entry[]): Paise {
  return entries.reduce((sum, e) => (e.kind === 'expense' && !e.deleted ? sum + e.amount : sum), 0);
}

/**
 * True if this member appears anywhere in the entries (as payer, sharer or in
 * a settlement), including removed ones, so their name keeps rendering.
 */
export function isMemberReferenced(memberId: string, entries: readonly Entry[]): boolean {
  return entries.some((e) =>
    e.kind === 'expense' ? e.paidBy === memberId || memberId in e.shares : e.from === memberId || e.to === memberId,
  );
}
