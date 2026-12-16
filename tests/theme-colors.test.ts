import { readFileSync, readdirSync, statSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * src/index.css is the single source of colour. A few places can't read CSS
 * variables (the HTML <head> before CSS loads, the PWA manifest), so they hold
 * copies of the background colour; these tests keep the copies in step and
 * keep hex colours out of components.
 */
const read = (p: string) => readFileSync(path.resolve(p), 'utf8');
const css = read('src/index.css');
const block = (selector: string) => css.slice(css.indexOf(`${selector} {`)).split('}')[0]!;
const token = (selector: string, name: string) => block(selector).match(new RegExp(`${name}:\\s*(#[0-9a-f]{6})`, 'i'))?.[1]?.toLowerCase();

describe('theme colours', () => {
  const lightBg = token(':root', '--bg');
  const darkBg = token('.dark', '--bg');

  it('defines a background for both themes', () => {
    expect(lightBg).toMatch(/^#[0-9a-f]{6}$/);
    expect(darkBg).toMatch(/^#[0-9a-f]{6}$/);
  });

  it('index.html uses the token backgrounds', () => {
    const html = read('index.html').toLowerCase();
    expect(html).toContain(`<meta name="theme-color" content="${lightBg}" />`);
    expect(html).toContain(`setattribute('content', '${darkBg}')`);
  });

  it('the PWA manifest uses the light background', () => {
    const cfg = read('vite.config.ts').toLowerCase();
    expect(cfg).toContain(`theme_color: '${lightBg}'`);
    expect(cfg).toContain(`background_color: '${lightBg}'`);
  });

  it('no component hard-codes a hex colour', () => {
    const files: string[] = [];
    const walk = (dir: string) => {
      for (const f of readdirSync(dir)) {
        const p = path.join(dir, f);
        if (statSync(p).isDirectory()) walk(p);
        else if (/\.tsx?$/.test(f) && !f.endsWith('.test.ts')) files.push(p);
      }
    };
    walk(path.resolve('src/components'));
    files.push(path.resolve('src/App.tsx'));
    const hex = /(?<![\w&])#(?:[0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})\b/i;
    const offenders = files.filter((f) => hex.test(readFileSync(f, 'utf8'))).map((f) => path.relative(process.cwd(), f));
    expect(offenders).toEqual([]);
  });
});
