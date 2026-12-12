import { ME_ID, type Entry, type Paise } from '../types';

/**
 * v2 (scaffolded): data for the monthly spending chart.
 *
 * Counts only MY share of each expense, not what I paid and not the group
 * total. If I pay ₹1,200 for a 4-way dinner, my spend is ₹300. Settlements
 * are repayments, not spending, so they are ignored.
 *
 * @returns months in ascending order, e.g. [{ month: '2026-11', paise: 30000 }]
 */
export function myMonthlyShare(entries: readonly Entry[], meId: string = ME_ID): { month: string; paise: Paise }[] {
  const byMonth = new Map<string, Paise>();
  for (const e of entries) {
    if (e.kind !== 'expense') continue;
    const share = e.shares[meId] ?? 0;
    if (share === 0) continue;
    const d = new Date(e.createdAt);
    const month = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    byMonth.set(month, (byMonth.get(month) ?? 0) + share);
  }
  return [...byMonth.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([month, paise]) => ({ month, paise }));
}
