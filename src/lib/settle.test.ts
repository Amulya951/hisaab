import { describe, expect, it } from 'vitest';
import { simplifyDebts } from './settle';
import { computeBalances } from './balances';
import { splitEqually } from './split';
import type { Entry, Paise, Transfer } from '../types';

/** Applies transfers to balances; a correct settlement leaves everyone at 0. */
function applyTransfers(balances: Record<string, Paise>, transfers: Transfer[]) {
  const after = { ...balances };
  for (const t of transfers) {
    after[t.from] = (after[t.from] ?? 0) + t.amount;
    after[t.to] = (after[t.to] ?? 0) - t.amount;
  }
  return after;
}

/** Small seeded PRNG (mulberry32) so the randomized test is reproducible. */
function rng(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

describe('simplifyDebts', () => {
  it('returns nothing when everyone is settled', () => {
    expect(simplifyDebts({})).toEqual([]);
    expect(simplifyDebts({ me: 0, rahul: 0 })).toEqual([]);
  });

  it('handles a simple two-person debt', () => {
    expect(simplifyDebts({ me: 50000, rahul: -50000 })).toEqual([{ from: 'rahul', to: 'me', amount: 50000 }]);
  });

  it('collapses a chain A→B→C into a single A→C payment', () => {
    // A owes B ₹100, B owes C ₹100 → B nets to 0, so A pays C directly.
    const balances = { a: -10000, b: 0, c: 10000 };
    expect(simplifyDebts(balances)).toEqual([{ from: 'a', to: 'c', amount: 10000 }]);
  });

  it('settles a classic trip: one payer, three sharers', () => {
    // Me paid ₹1,200 dinner split 4 ways → each friend owes me ₹300.
    const balances = { me: 90000, rahul: -30000, priya: -30000, amit: -30000 };
    const transfers = simplifyDebts(balances);
    expect(transfers).toHaveLength(3);
    expect(transfers.every((t) => t.to === 'me' && t.amount === 30000)).toBe(true);
  });

  it('pairs exact matches directly', () => {
    // b owes exactly what d is owed, so they settle with one payment;
    // a then pays c and e. 3 transfers for 5 people (the n−1 bound would be 4).
    const balances = { a: -600, b: -400, c: 500, d: 400, e: 100 };
    expect(simplifyDebts(balances)).toEqual([
      { from: 'b', to: 'd', amount: 400 },
      { from: 'a', to: 'c', amount: 500 },
      { from: 'a', to: 'e', amount: 100 },
    ]);
  });

  it('is deterministic regardless of key order', () => {
    const a = simplifyDebts({ x: -100, y: -100, z: 200 });
    const b = simplifyDebts({ z: 200, y: -100, x: -100 });
    expect(a).toEqual(b);
  });

  it('rejects balances that do not sum to zero', () => {
    expect(() => simplifyDebts({ me: 100, rahul: -99 })).toThrow(/sum to 0/);
  });

  it('rejects non-integer (rupee float) balances', () => {
    expect(() => simplifyDebts({ me: 0.5, rahul: -0.5 })).toThrow(/integer/);
  });

  it('works end-to-end with real expenses, settlements and odd-paisa splits', () => {
    const members = ['me', 'rahul', 'priya'];
    const entries: Entry[] = [
      // ₹100 between 3 → 33.34 / 33.33 / 33.33
      { kind: 'expense', id: '1', groupId: 'g', description: 'Chai', amount: 10000, paidBy: 'me', splitMode: 'equal', shares: splitEqually(10000, members), createdAt: 1 },
      { kind: 'expense', id: '2', groupId: 'g', description: 'Cab', amount: 45050, paidBy: 'rahul', splitMode: 'equal', shares: splitEqually(45050, members), createdAt: 2 },
      { kind: 'settlement', id: '3', groupId: 'g', from: 'priya', to: 'rahul', amount: 10000, createdAt: 3 },
    ];
    const balances = computeBalances(members, entries);
    expect(Object.values(balances).reduce((a, b) => a + b, 0)).toBe(0);

    const after = applyTransfers(balances, simplifyDebts(balances));
    expect(Object.values(after).every((v) => v === 0)).toBe(true);
  });

  it('property: always clears every balance with at most n−1 positive transfers', () => {
    const rand = rng(42);
    for (let run = 0; run < 500; run++) {
      const n = 2 + Math.floor(rand() * 9); // 2–10 people
      const ids = Array.from({ length: n }, (_, i) => `p${i}`);
      const balances: Record<string, Paise> = {};
      let sum = 0;
      for (const id of ids.slice(0, -1)) {
        const v = Math.floor((rand() - 0.5) * 2_00_000); // ±₹1,000
        balances[id] = v;
        sum += v;
      }
      balances[ids[n - 1]!] = -sum; // force the zero-sum invariant

      const transfers = simplifyDebts(balances);
      const nonZero = Object.values(balances).filter((v) => v !== 0).length;

      expect(transfers.every((t) => t.amount > 0 && Number.isInteger(t.amount) && t.from !== t.to)).toBe(true);
      expect(transfers.length).toBeLessThanOrEqual(Math.max(0, nonZero - 1));
      expect(Object.values(applyTransfers(balances, transfers)).every((v) => v === 0)).toBe(true);
    }
  });
});
