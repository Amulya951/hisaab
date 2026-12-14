import { describe, expect, it } from 'vitest';
import { computeBalances, isMemberReferenced, totalSpent } from './balances';
import type { Entry } from '../types';

const entries: Entry[] = [
  // Me paid ₹900 for 3 people (₹300 each)
  { kind: 'expense', id: 'e1', groupId: 'g', description: 'Dinner', amount: 90000, paidBy: 'me', splitMode: 'equal', shares: { me: 30000, a: 30000, b: 30000 }, createdAt: 1 },
  // a paid ₹500 exact split: me 200, a 300
  { kind: 'expense', id: 'e2', groupId: 'g', description: 'Cab', amount: 50000, paidBy: 'a', splitMode: 'exact', shares: { me: 20000, a: 30000 }, createdAt: 2 },
  // b paid me back ₹300
  { kind: 'settlement', id: 's1', groupId: 'g', from: 'b', to: 'me', amount: 30000, createdAt: 3 },
];

describe('computeBalances', () => {
  it('credits payers, debits sharers, and applies settlements', () => {
    expect(computeBalances(['me', 'a', 'b'], entries)).toEqual({
      me: 90000 - 30000 - 20000 - 30000, // +10000
      a: -30000 + 50000 - 30000, // -10000
      b: -30000 + 30000, // 0
    });
  });

  it('always sums to zero', () => {
    const bal = computeBalances(['me', 'a', 'b'], entries);
    expect(Object.values(bal).reduce((x, y) => x + y, 0)).toBe(0);
  });

  it('ignores removed (soft-deleted) entries', () => {
    const withRemoved: Entry[] = [...entries, { ...entries[0]!, id: 'gone', deleted: true } as Entry];
    expect(computeBalances(['me', 'a', 'b'], withRemoved)).toEqual(computeBalances(['me', 'a', 'b'], entries));
    expect(totalSpent(withRemoved)).toBe(totalSpent(entries));
  });

  it('includes members with no entries at 0', () => {
    expect(computeBalances(['me', 'z'], [])).toEqual({ me: 0, z: 0 });
  });
});

describe('totalSpent', () => {
  it('counts expenses but not settlements', () => {
    expect(totalSpent(entries)).toBe(140000);
  });
});

describe('isMemberReferenced', () => {
  it('detects payers, sharers and settlement parties', () => {
    expect(isMemberReferenced('a', entries)).toBe(true);
    expect(isMemberReferenced('b', entries)).toBe(true);
    expect(isMemberReferenced('nobody', entries)).toBe(false);
  });
});
