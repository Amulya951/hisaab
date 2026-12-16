import { describe, expect, it } from 'vitest';
import { buildSummaryText } from './summary';
import { createBackup, parseBackup } from './backup';
import { myMonthlyShare } from './stats';
import { computeBalances, totalSpent } from './balances';
import { simplifyDebts } from './settle';
import type { Entry, Group } from '../types';

const group: Group = {
  id: 'g',
  name: 'Goa trip',
  hostUid: 'u1',
  hostMemberId: 'me',
  memberUids: ['u1'],
  inviteToken: 'tok',
  createdAt: 0,
  updatedAt: 0,
  members: [
    { id: 'me', name: 'Me', uid: 'u1', removed: false, order: 0 },
    { id: 'r', name: 'Rahul', uid: null, removed: false, order: 1 },
    { id: 'p', name: 'Priya', uid: null, removed: false, order: 2 },
  ],
};
const entries: Entry[] = [
  { kind: 'expense', id: '1', groupId: 'g', description: 'Villa', amount: 900000, paidBy: 'me', splitMode: 'equal', shares: { me: 300000, r: 300000, p: 300000 }, createdAt: new Date(2026, 10, 20).getTime() },
  { kind: 'expense', id: '2', groupId: 'g', description: 'Scooty', amount: 60000, paidBy: 'r', splitMode: 'exact', shares: { me: 20000, r: 40000 }, createdAt: new Date(2026, 11, 2).getTime() },
];

describe('buildSummaryText', () => {
  it('produces a WhatsApp-ready summary', () => {
    const balances = computeBalances(['me', 'r', 'p'], entries);
    const text = buildSummaryText({
      group,
      totalSpent: totalSpent(entries),
      expenseCount: 2,
      balances,
      transfers: simplifyDebts(balances),
      nameOf: (id) => group.members.find((m) => m.id === id)!.name,
    });
    expect(text).toBe(
      [
        '*Goa trip* · Hisaab',
        'Total spent: ₹9,600 (2 expenses)',
        '',
        '*Who pays whom*',
        '• Priya → Me: ₹3,000',
        '• Rahul → Me: ₹2,800',
        '',
        '*Balances*',
        '• Me: gets back ₹5,800',
        '• Rahul: owes ₹2,800',
        '• Priya: owes ₹3,000',
        '',
        '_Sent from Hisaab: split without the paywall_',
      ].join('\n'),
    );
  });

  it('says all settled when there is nothing to pay', () => {
    const text = buildSummaryText({ group, totalSpent: 0, expenseCount: 0, balances: {}, transfers: [], nameOf: (id) => id });
    expect(text).toContain('All settled up');
  });
});

describe('backup', () => {
  it('round-trips', () => {
    const json = createBackup({ groups: [group], entries }, new Date('2026-12-12T00:00:00Z'));
    expect(parseBackup(json)).toEqual({ ok: true, data: { groups: [group], entries } });
  });

  it('rejects garbage without throwing', () => {
    expect(parseBackup('nope')).toMatchObject({ ok: false });
    expect(parseBackup('{"app":"other"}')).toMatchObject({ ok: false });
    expect(parseBackup('{"app":"hisaab","version":99,"data":{}}')).toMatchObject({ ok: false });
  });
});

describe('myMonthlyShare', () => {
  it('counts only my share, per month', () => {
    expect(myMonthlyShare(entries, 'me')).toEqual([
      { month: '2026-11', paise: 300000 },
      { month: '2026-12', paise: 20000 },
    ]);
  });
});
