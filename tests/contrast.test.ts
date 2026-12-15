import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * WCAG AA for every colour pairing the UI uses, in both themes, read straight
 * from the tokens in src/index.css: 4.5:1 for text, 3:1 for control outlines
 * and the focus ring (WCAG 1.4.3 / 1.4.11). Change a token and this re-checks it.
 */
const css = readFileSync(path.resolve('src/index.css'), 'utf8');

function tokens(selector: string): Record<string, string> {
  const block = css.slice(css.indexOf(`${selector} {`)).split('}')[0]!;
  return Object.fromEntries([...block.matchAll(/--([\w-]+):\s*(#[0-9a-f]{6})\b/gi)].map((m) => [m[1]!, m[2]!.toLowerCase()]));
}

type RGB = [number, number, number];
const rgb = (hex: string): RGB => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) as RGB;
/** `top` at `alpha` over `under`, composited in sRGB like the browser does (e.g. bg-accent/15). */
const over = (top: string, alpha: number, under: string): RGB => {
  const a = rgb(top), b = rgb(under);
  return [0, 1, 2].map((i) => a[i]! * alpha + b[i]! * (1 - alpha)) as RGB;
};
const lum = ([r, g, b]: RGB) => {
  const f = (v: number) => ((v /= 255) <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
  return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
};
const ratio = (a: RGB, b: RGB) => {
  const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p) as [number, number];
  return (x + 0.05) / (y + 0.05);
};

for (const [theme, selector] of [['light', ':root'], ['dark', '.dark']] as const) {
  describe(`${theme} theme contrast`, () => {
    const t = { ...tokens(':root'), ...(selector === '.dark' ? tokens('.dark') : {}) };
    const c = (name: string) => rgb(t[name]!);
    const surfaces = ['bg', 'surface', 'surface-2'];

    const text: [string, RGB, string, RGB][] = [];
    for (const fg of ['ink', 'muted', 'pos', 'neg', 'gold-ink', 'danger', 'accent']) {
      for (const bg of surfaces) text.push([fg, c(fg), bg, c(bg)]);
    }
    text.push(['accent-ink', c('accent-ink'), 'accent', c('accent')]);
    text.push(['danger-ink', c('danger-ink'), 'danger', c('danger')]);
    for (let i = 1; i <= 8; i++) text.push(['on-tone', c('on-tone'), `tone-${i}`, c(`tone-${i}`)]);
    // Tinted panels and faded labels actually used in components.
    text.push(['ink', c('ink'), 'accent/15 on bg', over(t.accent!, 0.15, t.bg!)]);
    text.push(['muted', c('muted'), 'accent/10 on bg', over(t.accent!, 0.1, t.bg!)]);
    text.push(['pos', c('pos'), 'accent/15 on surface', over(t.accent!, 0.15, t.surface!)]);
    text.push(['pos', c('pos'), 'accent/20 on surface', over(t.accent!, 0.2, t.surface!)]);
    text.push(['muted', c('muted'), 'surface-2/70 on surface', over(t['surface-2']!, 0.7, t.surface!)]);
    text.push(['pos at 80%', over(t.pos!, 0.8, t.surface!), 'surface', c('surface')]);
    text.push(['neg at 80%', over(t.neg!, 0.8, t.surface!), 'surface', c('surface')]);
    // Phase 5: Delete button hover, history row hover and the expanded row's panel.
    text.push(['danger', c('danger'), 'line (hover)', c('line')]);
    for (const fg of ['ink', 'muted', 'pos', 'neg']) {
      text.push([fg, c(fg), 'surface-2/40 on surface', over(t['surface-2']!, 0.4, t.surface!)]);
      text.push([fg, c(fg), 'surface-2/50 on surface', over(t['surface-2']!, 0.5, t.surface!)]);
    }

    it.each(text)('%s on %s ≥ 4.5:1', (_fg, fg, _bg, bg) => {
      expect(ratio(fg, bg)).toBeGreaterThanOrEqual(4.5);
    });

    const outlines = surfaces.flatMap((bg) => [
      ['line-strong', bg] as const,
      ['focus', bg] as const,
    ]);
    it.each(outlines)('%s on %s ≥ 3:1', (fg, bg) => {
      expect(ratio(c(fg), c(bg))).toBeGreaterThanOrEqual(3);
    });
  });
}
