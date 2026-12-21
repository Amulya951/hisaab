import { describe, expect, it } from 'vitest';
import { createRateLimiter } from './rateLimit';

describe('createRateLimiter (sliding window)', () => {
  it('allows up to max events per window, then refuses', () => {
    let t = 0;
    const limiter = createRateLimiter({ max: 20, windowMs: 60_000, now: () => t });
    for (let i = 0; i < 20; i++) {
      expect(limiter.take()).toBe(true);
      t += 100;
    }
    expect(limiter.take()).toBe(false);
    expect(limiter.take()).toBe(false); // refusals don't count towards the limit
  });

  it('frees a slot exactly when the oldest event leaves the window', () => {
    let t = 1_000;
    const limiter = createRateLimiter({ max: 2, windowMs: 60_000, now: () => t });
    expect(limiter.take()).toBe(true); // at 1,000
    t = 31_000;
    expect(limiter.take()).toBe(true); // at 31,000
    expect(limiter.take()).toBe(false);
    expect(limiter.retryAfter()).toBe(30_000);
    t = 60_999;
    expect(limiter.take()).toBe(false);
    t = 61_000; // the first event is now 60s old
    expect(limiter.retryAfter()).toBe(0);
    expect(limiter.take()).toBe(true);
    expect(limiter.take()).toBe(false);
  });

  it('slides rather than resetting on fixed boundaries', () => {
    let t = 59_000;
    const limiter = createRateLimiter({ max: 3, windowMs: 60_000, now: () => t });
    expect([limiter.take(), limiter.take(), limiter.take()]).toEqual([true, true, true]);
    t = 61_000; // a fixed per-minute bucket would have reset here
    expect(limiter.take()).toBe(false);
  });
});
