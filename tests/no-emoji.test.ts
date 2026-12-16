import { readFileSync, readdirSync, statSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * No emoji as UI. The one exception is the lookup in iconKeys.ts, which
 * recognises emoji that older expenses have saved in their description and
 * shows the matching icon instead.
 */
const ALLOWED = new Set(['src/components/ui/iconKeys.ts']);

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((f) => {
    const p = path.join(dir, f);
    return statSync(p).isDirectory() ? files(p) : /\.tsx?$/.test(f) && !/\.test\.tsx?$/.test(f) ? [p] : [];
  });
}

describe('no emoji in the UI', () => {
  it('components, App and index.html contain no emoji', () => {
    const list = [...files(path.resolve('src/components')), path.resolve('src/App.tsx'), path.resolve('index.html')];
    const emoji = /\p{Extended_Pictographic}/u;
    const offenders = list
      .map((f) => path.relative(process.cwd(), f).replaceAll('\\', '/'))
      .filter((f) => !ALLOWED.has(f))
      .flatMap((f) =>
        readFileSync(f, 'utf8')
          .split('\n')
          .map((line, i) => ({ line, i }))
          .filter(({ line }) => emoji.test(line))
          .map(({ line, i }) => `${f}:${i + 1}: ${line.trim()}`),
      );
    expect(offenders).toEqual([]);
  });
});
