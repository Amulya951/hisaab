import { beforeEach, describe, expect, it } from 'vitest';
import { WRITES_PER_MINUTE, WriteLimitError, guardWrite, resetWriteGuard } from './guard';

let clock = 0;
beforeEach(() => {
  clock = 1_000_000;
  resetWriteGuard(() => clock);
});

/** A write whose outcome the test decides. */
function deferred() {
  let resolve!: () => void;
  let reject!: (e: Error) => void;
  const promise = new Promise<void>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}
const settle = () => new Promise((r) => setTimeout(r, 0));

describe('write guard', () => {
  it('sends the same change only once, while on its way and after it is saved', async () => {
    let sends = 0;
    const w = deferred();
    const send = () => {
      sends++;
      return w.promise;
    };
    expect(guardWrite('entry:a', send)).not.toBeNull();
    expect(guardWrite('entry:a', send)).toBeNull(); // double tap
    w.resolve();
    await settle();
    expect(guardWrite('entry:a', send)).toBeNull(); // already saved
    expect(sends).toBe(1);
  });

  it('lets a refused change be tried again', async () => {
    const w = deferred();
    const p = guardWrite('entry:b', () => w.promise)!;
    p.catch(() => {});
    w.reject(new Error('permission-denied'));
    await settle();
    expect(guardWrite('entry:b', () => Promise.resolve())).not.toBeNull();
  });

  it('different changes do not block each other', () => {
    expect(guardWrite('entry:c', () => Promise.resolve())).not.toBeNull();
    expect(guardWrite('entry:d', () => Promise.resolve())).not.toBeNull();
    expect(guardWrite(null, () => Promise.resolve())).not.toBeNull();
    expect(guardWrite(null, () => Promise.resolve())).not.toBeNull();
  });

  it(`allows ${WRITES_PER_MINUTE} changes a minute, then refuses before sending anything`, () => {
    let sends = 0;
    const send = () => {
      sends++;
      return Promise.resolve();
    };
    for (let i = 0; i < WRITES_PER_MINUTE; i++) {
      clock += 100;
      guardWrite(null, send);
    }
    clock += 100;
    expect(() => guardWrite(null, send)).toThrow(WriteLimitError);
    expect(sends).toBe(WRITES_PER_MINUTE);
    try {
      guardWrite(`entry:x`, send);
    } catch (err) {
      expect((err as WriteLimitError).code).toBe('hisaab/too-fast');
      expect((err as WriteLimitError).retryAfterMs).toBeGreaterThan(0);
    }
    // A minute after the first one, there's room again.
    clock = 1_000_000 + 60_100;
    expect(guardWrite(null, send)).not.toBeNull();
  });

  it('a repeat does not use up the limit', () => {
    guardWrite('entry:e', () => new Promise(() => {}));
    for (let i = 0; i < 100; i++) expect(guardWrite('entry:e', () => Promise.resolve())).toBeNull();
    for (let i = 1; i < WRITES_PER_MINUTE; i++) guardWrite(null, () => Promise.resolve());
    expect(() => guardWrite(null, () => Promise.resolve())).toThrow(WriteLimitError);
  });
});
