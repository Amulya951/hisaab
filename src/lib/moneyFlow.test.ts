import { describe, expect, it } from 'vitest';
import { formatToData } from 'number-flow/lite';
import { formatINR, MAX_PAISE } from './money';
import { inrFlow } from './moneyFlow';

/** What NumberFlow will draw for these props (its own formatter, as the component uses it). */
function drawn(paise: number, opts?: { sign?: boolean }) {
  const p = inrFlow(paise, opts);
  return formatToData(p.value, new Intl.NumberFormat(p.locales, p.format), p.prefix).valueAsString;
}

describe('inrFlow (rolling amounts) matches formatINR', () => {
  const samples = [
    0,
    1,
    5,
    10,
    50,
    99,
    100,
    101,
    150,
    999,
    1000,
    12345,
    100000,
    123450,
    579637,
    1779450,
    9999999,
    10000000,
    12345678,
    123456789,
    1000000000,
    MAX_PAISE - 1,
    MAX_PAISE,
  ];

  it.each(samples)('%i paise', (p) => {
    expect(drawn(p)).toBe(formatINR(p));
  });

  it.each(samples.filter((p) => p > 0))('-%i paise', (p) => {
    expect(drawn(-p)).toBe(formatINR(-p));
  });

  it('keeps the explicit + sign option', () => {
    expect(drawn(250, { sign: true })).toBe(formatINR(250, { sign: true }));
    expect(drawn(250, { sign: true })).toBe('+₹2.50');
    expect(drawn(0, { sign: true })).toBe('₹0');
  });

  it('agrees on a spread of values, including awkward paise', () => {
    for (let p = 0; p < 500_000; p += 997) expect(drawn(p)).toBe(formatINR(p));
  });

  it('never goes through a float (value is the exact decimal string)', () => {
    expect(typeof inrFlow(579637).value).toBe('string');
    expect(String(inrFlow(579637).value)).toBe('5796.37');
    expect(String(inrFlow(10).value)).toBe('0.10');
    expect(String(inrFlow(120000).value)).toBe('1200');
  });
});
