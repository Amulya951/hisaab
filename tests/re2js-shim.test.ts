import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { RE2JS } from '../src/vendor/re2js-lite';

/**
 * The browser build swaps Firestore's re2js for src/vendor/re2js-lite.ts (see vite.config.ts).
 * These checks pin what Firestore asks of re2js, so a Firebase update that uses more of it
 * fails here instead of quietly misbehaving.
 */
const DIST = path.resolve('node_modules/@firebase/firestore/dist');
const browserFiles = readdirSync(DIST)
  .filter((f) => f.endsWith('.esm.js'))
  .map((f) => readFileSync(path.join(DIST, f), 'utf8'))
  .filter((src) => /from\s*['"]re2js['"]/.test(src));

describe('re2js stand-in', () => {
  it("Firestore's browser build still uses only RE2JS.compile(...).matches / .test", () => {
    expect(browserFiles.length).toBeGreaterThan(0);
    for (const src of browserFiles) {
      expect(src).toMatch(/import\s*\{\s*RE2JS\s*\}\s*from\s*['"]re2js['"]/);
      expect(new Set(src.match(/RE2JS\.\w+/g))).toEqual(new Set(['RE2JS.compile']));
      // Each compiled pattern is used for .matches(...) or .test(...) only
      expect(src.match(/RE2JS\.compile\(/g)).toHaveLength(3);
      expect(src).toMatch(/RE2JS\.compile\(\w+\)\.matches\(/);
      expect(src).toMatch(/(\w+) = RE2JS\.compile\(\w+\);[\s\S]{0,200}?\b\1\.test\(/);
      expect(src).toMatch(/(\w+) = RE2JS\.compile\(\w+\);[\s\S]{0,200}?\b\1\.matches\(/);
    }
  });

  it('matches() checks the whole string, test() any part of it', () => {
    const re = RE2JS.compile('ca[bt]');
    expect(re.matches('cab')).toBe(true);
    expect(re.matches('a cab')).toBe(false);
    expect(re.test('a cab ride')).toBe(true);
    expect(re.test('dog')).toBe(false);
    expect(RE2JS.compile('a|b').matches('ab')).toBe(false); // alternation stays inside the anchors
    expect(RE2JS.compile('^x.*$').matches('xyz')).toBe(true);
  });

  it('throws on a pattern it cannot read, like re2js', () => {
    expect(() => RE2JS.compile('(')).toThrow();
  });
});
