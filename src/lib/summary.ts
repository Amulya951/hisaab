import type { Entry, Group, Paise, Transfer } from '../types';
import { formatINR } from './money';
import { totalSpent } from './balances';

export interface SummaryInput {
  group: Group;
  entries: readonly Entry[];
  balances: Record<string, Paise>;
  transfers: readonly Transfer[];
  nameOf: (memberId: string) => string;
}

/**
 * Plain-text group summary for pasting into WhatsApp.
 * WhatsApp renders *text* as bold and _text_ as italics.
 */
export function buildSummaryText({ group, entries, balances, transfers, nameOf }: SummaryInput): string {
  const expenseCount = entries.filter((e) => e.kind === 'expense' && !e.deleted).length;
  const lines: string[] = [
    `*${group.name}* · Hisaab`,
    `Total spent: ${formatINR(totalSpent(entries))} (${expenseCount} ${expenseCount === 1 ? 'expense' : 'expenses'})`,
    '',
  ];

  if (transfers.length === 0) {
    lines.push('All settled up ✅');
  } else {
    lines.push('*Who pays whom*');
    for (const t of transfers) lines.push(`• ${nameOf(t.from)} → ${nameOf(t.to)}: ${formatINR(t.amount)}`);

    lines.push('', '*Balances*');
    // Only list members still in the group, or anyone with money outstanding.
    const visible = group.members.filter((m) => !m.removed || (balances[m.id] ?? 0) !== 0);
    for (const m of visible) {
      const b = balances[m.id] ?? 0;
      const status = b > 0 ? `gets back ${formatINR(b)}` : b < 0 ? `owes ${formatINR(-b)}` : 'settled up';
      lines.push(`• ${nameOf(m.id)}: ${status}`);
    }
  }

  lines.push('', '_Sent from Hisaab: split without the paywall_');
  return lines.join('\n');
}
