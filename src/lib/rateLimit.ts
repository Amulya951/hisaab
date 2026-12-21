/**
 * Sliding-window limiter: at most `max` events in any `windowMs` span.
 *
 * Used to cap how many changes one browser tab can send to the database
 * (firebase/actions.ts), so a stuck button, a UI loop or frantic tapping
 * can't burn through the project's daily write quota. People never get near
 * it in normal use: 20 changes a minute is one every three seconds.
 */
export interface RateLimiter {
  /** Records an event and returns true, or returns false (recording nothing) if the limit is reached. */
  take(): boolean;
  /** Milliseconds until another event would be allowed (0 if one is allowed now). */
  retryAfter(): number;
}

export function createRateLimiter(opts: { max: number; windowMs: number; now?: () => number }): RateLimiter {
  const { max, windowMs, now = Date.now } = opts;
  const times: number[] = [];
  const prune = (t: number) => {
    while (times.length > 0 && times[0]! <= t - windowMs) times.shift();
  };
  return {
    take() {
      const t = now();
      prune(t);
      if (times.length >= max) return false;
      times.push(t);
      return true;
    },
    retryAfter() {
      const t = now();
      prune(t);
      return times.length < max ? 0 : times[0]! + windowMs - t;
    },
  };
}
