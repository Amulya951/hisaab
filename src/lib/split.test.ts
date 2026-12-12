import { describe, expect, it } from 'vitest';
import { checkExactSplit, splitEqually, withoutZeroShares } from './split';

const sum = (r: Record<string, number>) => Object.values(r).reduce((a, b) => a + b, 0);

describe('splitEqually', () => {
  it('splits evenly when divisible', () => {
    expect(splitEqually(120000, ['me', 'a', 'b', 'c'])).toEqual({ me: 30000, a: 30000, b: 30000, c: 30000 });
  });

  it('gives leftover paise to the first members so the total matches exactly', () => {
    // ₹100 / 3 = ₹33.34 + ₹33.33 + ₹33.33
    const shares = splitEqually(10000, ['me', 'a', 'b']);
    expect(shares).toEqual({ me: 3334, a: 3333, b: 3333 });
    expect(sum(shares)).toBe(10000);
  });

  it('never loses or creates a paisa for any total / group size', () => {
    for (let total = 0; total <= 1000; total += 7) {
      for (let n = 1; n <= 12; n++) {
        const ids = Array.from({ length: n }, (_, i) => `m${i}`);
        const shares = splitEqually(total, ids);
        expect(sum(shares)).toBe(total);
        const vals = Object.values(shares);
        expect(Math.max(...vals) - Math.min(...vals)).toBeLessThanOrEqual(1);
      }
    }
  });

  it('rejects bad input', () => {
    expect(() => splitEqually(100, [])).toThrow();
    expect(() => splitEqually(10.5, ['a'])).toThrow();
    expect(() => splitEqually(-1, ['a'])).toThrow();
    expect(() => splitEqually(100, ['a', 'a'])).toThrow(/unique/);
  });
});

describe('checkExactSplit', () => {
  it('accepts shares that add up to the total', () => {
    expect(checkExactSplit(50000, { me: 20000, a: 30000 })).toEqual({ ok: true, assigned: 50000, remaining: 0 });
  });

  it('reports how much is left or over-assigned', () => {
    expect(checkExactSplit(50000, { me: 20000 })).toMatchObject({ ok: false, remaining: 30000 });
    expect(checkExactSplit(50000, { me: 60000 })).toMatchObject({ ok: false, remaining: -10000 });
  });

  it('rejects all-zero or negative shares', () => {
    expect(checkExactSplit(0, { me: 0 }).ok).toBe(false);
    expect(checkExactSplit(100, { me: 200, a: -100 }).ok).toBe(false);
  });
});

describe('withoutZeroShares', () => {
  it('drops people with no share', () => {
    expect(withoutZeroShares({ me: 100, a: 0, b: 50 })).toEqual({ me: 100, b: 50 });
  });
});
