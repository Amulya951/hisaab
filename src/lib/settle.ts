import type { Paise, Transfer } from '../types';

interface Party {
  id: string;
  amount: Paise; // always positive: how much they owe, or are owed
}

// Largest amount first; ties broken by id so the output is deterministic.
const byAmountDesc = (a: Party, b: Party) => b.amount - a.amount || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);

/**
 * Turns net balances into a short list of "X pays Y ₹Z" transfers.
 *
 * Finding the true minimum number of transfers is NP-hard (it reduces to
 * subset-sum), so this uses the standard greedy approach:
 *
 *   1. Exact-match pass: if a debtor owes exactly what a creditor is owed,
 *      pair them directly. Each such pair settles two people with one payment.
 *   2. Greedy pass: repeatedly match the largest debtor with the largest
 *      creditor and transfer the smaller of the two amounts. Each step zeroes
 *      at least one person, so there are at most (people with a balance − 1)
 *      transfers.
 *
 * @param balances memberId → net paise (positive = owed money). Must sum to 0.
 */
export function simplifyDebts(balances: Record<string, Paise>): Transfer[] {
  const values = Object.values(balances);
  if (!values.every(Number.isSafeInteger)) throw new RangeError('Balances must be integer paise');
  const sum = values.reduce((a, b) => a + b, 0);
  if (sum !== 0) throw new RangeError(`Balances must sum to 0 (got ${sum}). This is a bug in the caller.`);

  let debtors: Party[] = [];
  let creditors: Party[] = [];
  for (const [id, amount] of Object.entries(balances)) {
    if (amount < 0) debtors.push({ id, amount: -amount });
    else if (amount > 0) creditors.push({ id, amount });
  }
  debtors.sort(byAmountDesc);
  creditors.sort(byAmountDesc);

  const transfers: Transfer[] = [];

  // 1. Exact matches.
  for (const d of debtors) {
    const c = creditors.find((c) => c.amount === d.amount && c.amount > 0);
    if (c) {
      transfers.push({ from: d.id, to: c.id, amount: d.amount });
      c.amount = 0;
      d.amount = 0;
    }
  }
  debtors = debtors.filter((p) => p.amount > 0);
  creditors = creditors.filter((p) => p.amount > 0);

  // 2. Greedy largest-to-largest.
  while (debtors.length > 0 && creditors.length > 0) {
    debtors.sort(byAmountDesc);
    creditors.sort(byAmountDesc);
    const d = debtors[0]!;
    const c = creditors[0]!;
    const amount = Math.min(d.amount, c.amount);

    transfers.push({ from: d.id, to: c.id, amount });
    d.amount -= amount;
    c.amount -= amount;
    if (d.amount === 0) debtors.shift();
    if (c.amount === 0) creditors.shift();
  }

  return transfers;
}
