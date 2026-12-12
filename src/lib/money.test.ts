import { describe, expect, it } from 'vitest';
import { formatINR, paiseToInput, parseRupees } from './money';

describe('parseRupees', () => {
  it.each([
    ['12', 1200],
    ['12.5', 1250],
    ['12.05', 1205],
    ['.75', 75],
    ['0', 0],
    ['1,23,456.78', 12345678],
    ['₹ 99', 9900],
    ['10.', 1000],
  ])('parses %s → %i paise', (input, expected) => {
    expect(parseRupees(input)).toBe(expected);
  });

  it('avoids float errors (0.1 + 0.2 style)', () => {
    // 19.99 * 100 = 1998.9999999999998 in floating point
    expect(parseRupees('19.99')).toBe(1999);
    expect(parseRupees('1.15')).toBe(115);
  });

  it.each(['', 'abc', '12.345', '-5', '1e5', '1.2.3', '.'])('rejects %j', (input) => {
    expect(parseRupees(input)).toBeNull();
  });

  it('rejects absurdly large amounts', () => {
    expect(parseRupees('999999999999')).toBeNull();
  });
});

describe('formatINR', () => {
  it('uses Indian digit grouping and hides zero paise', () => {
    expect(formatINR(12345678)).toBe('₹1,23,456.78');
    expect(formatINR(120000)).toBe('₹1,200');
    expect(formatINR(5)).toBe('₹0.05');
    expect(formatINR(0)).toBe('₹0');
  });

  it('handles signs', () => {
    expect(formatINR(-4550)).toBe('-₹45.50');
    expect(formatINR(4550, { sign: true })).toBe('+₹45.50');
  });
});

describe('paiseToInput', () => {
  it('round-trips with parseRupees', () => {
    for (const p of [0, 5, 50, 1200, 1250, 12345678]) {
      expect(parseRupees(paiseToInput(p))).toBe(p);
    }
  });
});
