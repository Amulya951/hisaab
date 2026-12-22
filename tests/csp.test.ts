import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * The Content-Security-Policy in vercel.json is what stops injected scripts
 * from running. These checks keep it in step with index.html (the inline
 * theme script is allowed by its hash, so editing that script needs a new
 * hash) and keep the protections that matter from being dropped.
 */
const read = (p: string) => readFileSync(path.resolve(p), 'utf8');

const vercel = JSON.parse(read('vercel.json')) as {
  headers: { source: string; headers: { key: string; value: string }[] }[];
};
const csp = vercel.headers
  .find((h) => h.source === '/(.*)')!
  .headers.find((h) => h.key === 'Content-Security-Policy')!.value;
const directives = new Map(
  csp.split(';').map((d) => {
    const [name, ...values] = d.trim().split(/\s+/);
    return [name!, values] as const;
  }),
);
const sources = (name: string) => directives.get(name) ?? [];

describe('Content-Security-Policy', () => {
  it('allows the inline theme script by its exact hash', () => {
    const html = read('index.html');
    const inline = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => m[1]!);
    expect(inline.length).toBeGreaterThan(0);
    for (const code of inline) {
      // Production builds from git, which stores LF line endings.
      const hash = createHash('sha256').update(code.replace(/\r\n/g, '\n')).digest('base64');
      expect(sources('script-src')).toContain(`'sha256-${hash}'`);
    }
  });

  it('never allows inline or eval-ed script in general', () => {
    expect(sources('script-src')).not.toContain("'unsafe-inline'");
    expect(sources('script-src')).not.toContain("'unsafe-eval'");
  });

  it('styles: from the site, plus inline (motion and NumberFlow add <style> elements with computed rules)', () => {
    expect(sources('style-src')).toEqual(["'self'", "'unsafe-inline'"]);
  });

  it('allows no Google sign-in popup machinery (email + password only, see firebase/app.ts)', () => {
    expect(csp).not.toContain('apis.google.com');
    expect(csp).not.toContain('firebaseapp.com');
  });

  it('keeps the essential protections', () => {
    expect(sources('default-src')).toEqual(["'self'"]);
    expect(sources('object-src')).toEqual(["'none'"]);
    expect(sources('base-uri')).toEqual(["'self'"]);
    expect(sources('form-action')).toEqual(["'self'"]);
    expect(sources('frame-ancestors')).toEqual(["'none'"]);
  });

  it('lets the app reach Firebase and nothing it does not need', () => {
    expect(sources('connect-src')).toEqual(
      expect.arrayContaining([
        "'self'",
        'https://*.googleapis.com',
        'https://*.firebaseio.com',
        'wss://*.firebaseio.com',
        'https://identitytoolkit.googleapis.com',
        'https://securetoken.googleapis.com',
      ]),
    );
    expect(sources('connect-src')).not.toContain('*');
    expect(sources('connect-src')).not.toContain('https:');
  });

  it('serves fonts, the service worker and the manifest from the site itself; photos may be data: URLs', () => {
    expect(sources('font-src')).toEqual(["'self'"]);
    expect(sources('worker-src')).toEqual(["'self'"]);
    expect(sources('manifest-src')).toEqual(["'self'"]);
    // cleardot.gif: Firestore's own connection test, loaded when the network drops.
    expect(sources('img-src')).toEqual(["'self'", 'data:', 'blob:', 'https://www.google.com/images/cleardot.gif']);
  });
});
