import { describe, expect, it } from 'vitest';
import { applyDelta, entryEffect, isEmptyDelta, isZeroSum, ledgerDelta, readLedger, summarizeLedger, type Ledger } from './ledger';
import { computeBalances, totalSpent } from './balances';
import { splitEqually } from './split';
import type { Entry, Expense, Settlement } from '../types';

const expense = (id: string, amount: number, paidBy: string, shares: Record<string, number>, extra: Partial<Expense> = {}): Expense => ({
  kind: 'expense', id, groupId: 'g', description: id, amount, paidBy, splitMode: 'exact', shares, createdAt: 1, ...extra,
});
const payment = (id: string, from: string, to: string, amount: number, extra: Partial<Settlement> = {}): Settlement => ({
  kind: 'settlement', id, groupId: 'g', from, to, amount, createdAt: 1, ...extra,
});

const sum = (r: Record<string, number>) => Object.values(r).reduce((a, b) => a + b, 0);

describe('entryEffect / ledgerDelta', () => {
  it('an expense credits the payer and debits each share', () => {
    expect(entryEffect(expense('e', 900, 'a', { a: 300, b: 300, c: 300 }))).toEqual({ a: 600, b: -300, c: -300 });
  });

  it('a payment moves money from payer to receiver', () => {
    expect(entryEffect(payment('p', 'b', 'a', 500))).toEqual({ b: 500, a: -500 });
  });

  it('removed entries move nothing', () => {
    expect(entryEffect(expense('e', 900, 'a', { b: 900 }, { deleted: true }))).toEqual({});
  });

  it('create, edit and remove produce exact, zero-sum deltas', () => {
    const v1 = expense('e', 1000, 'a', { a: 500, b: 500 });
    const v2 = expense('e', 1201, 'b', { a: 401, b: 400, c: 400 });
    const gone = { ...v2, deleted: true };

    const create = ledgerDelta(null, v1);
    expect(create).toEqual({ balances: { a: 500, b: -500 }, entryCount: 1, expenseCount: 1, totalSpent: 1000 });

    const edit = ledgerDelta(v1, v2);
    expect(sum(edit.balances)).toBe(0);
    expect(edit).toEqual({ balances: { a: -901, b: 1301, c: -400 }, entryCount: 0, expenseCount: 0, totalSpent: 201 });

    const remove = ledgerDelta(v2, gone);
    expect(remove).toEqual({ balances: { a: 401, b: -801, c: 400 }, entryCount: -1, expenseCount: -1, totalSpent: -1201 });
  });

  it('an edit that changes no money is empty (nothing to increment)', () => {
    const v1 = expense('e', 1000, 'a', { a: 500, b: 500 });
    expect(isEmptyDelta(ledgerDelta(v1, { ...v1, description: 'Renamed' }))).toBe(true);
  });
});

describe('summarizeLedger', () => {
  it('matches computeBalances and totalSpent, including zeros for everyone', () => {
    const entries: Entry[] = [
      expense('1', 900000, 'me', { me: 300000, r: 300000, p: 300000 }),
      expense('2', 60000, 'r', { me: 20000, r: 40000 }),
      payment('3', 'p', 'me', 100000),
      expense('4', 5000, 'p', { p: 5000 }, { deleted: true }),
    ];
    const ledger = summarizeLedger(['me', 'r', 'p', 'x'], entries);
    expect(ledger.balances).toEqual(computeBalances(['me', 'r', 'p', 'x'], entries));
    expect(ledger.totalSpent).toBe(totalSpent(entries));
    expect(ledger).toMatchObject({ entryCount: 3, expenseCount: 2 });
  });
});

/** Tiny deterministic PRNG so the property test is repeatable. */
function rng(seed: number) {
  return () => {
    seed = (seed * 1103515245 + 12345) & 0x7fffffff;
    return seed / 0x7fffffff;
  };
}

describe('running totals = recomputing from scratch (property test)', () => {
  it('stays exact and zero-sum across 2,000 random adds, edits and removals', () => {
    const rand = rng(42);
    const people = ['a', 'b', 'c', 'd', 'e', 'f'];
    const pick = <T,>(xs: readonly T[]) => xs[Math.floor(rand() * xs.length)]!;
    const live = new Map<string, Entry>();
    const ledger: Ledger = summarizeLedger(people, []);

    const randomEntry = (id: string): Entry => {
      const amount = 1 + Math.floor(rand() * 1_000_000);
      if (rand() < 0.25) {
        const from = pick(people);
        const to = pick(people.filter((p) => p !== from));
        return payment(id, from, to, amount);
      }
      const who = people.filter(() => rand() < 0.6);
      const sharers = who.length ? who : [pick(people)];
      return expense(id, amount, pick(people), splitEqually(amount, sharers));
    };

    for (let step = 0; step < 2000; step++) {
      const ids = [...live.keys()];
      const r = rand();
      let before: Entry | null = null;
      let after: Entry;
      if (ids.length === 0 || r < 0.5) {
        after = randomEntry(`e${step}`);
      } else if (r < 0.8) {
        const id = pick(ids);
        before = live.get(id)!;
        after = before.deleted ? before : randomEntry(id);
      } else {
        const id = pick(ids);
        before = live.get(id)!;
        after = { ...before, deleted: true };
      }
      applyDelta(ledger, ledgerDelta(before, after));
      live.set(after.id, after);

      expect(isZeroSum(ledger.balances)).toBe(true);
    }

    expect(ledger).toEqual(summarizeLedger(people, [...live.values()]));
  });
});

describe('readLedger', () => {
  it('accepts a well-formed ledger', () => {
    expect(readLedger({ balances: { a: 5, b: -5 }, entryCount: 1, expenseCount: 1, totalSpent: 5 })).toEqual({
      balances: { a: 5, b: -5 }, entryCount: 1, expenseCount: 1, totalSpent: 5,
    });
  });

  it('treats groups without one (created before running totals) as having none', () => {
    expect(readLedger({})).toBeNull();
  });

  it('rejects balances that do not add up, fractions and bad counts', () => {
    expect(readLedger({ balances: { a: 5, b: -4 }, entryCount: 1, expenseCount: 1, totalSpent: 5 })).toBeNull();
    expect(readLedger({ balances: { a: 0.5, b: -0.5 }, entryCount: 1, expenseCount: 1, totalSpent: 5 })).toBeNull();
    expect(readLedger({ balances: { a: 5, b: -5 }, entryCount: -1, expenseCount: 1, totalSpent: 5 })).toBeNull();
    expect(readLedger({ balances: [5, -5], entryCount: 1, expenseCount: 1, totalSpent: 5 })).toBeNull();
  });
});
