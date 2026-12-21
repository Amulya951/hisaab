import { useState } from 'react';
import { create } from 'zustand';
import { createRateLimiter } from '../lib/rateLimit';
import { newId } from '../utils/id';

/**
 * Traffic control for writes started by people (taps, forms). Two jobs:
 *
 *  1. The same change is never sent twice. A double tap on "Save", or a
 *     form submitted again before it closes, would otherwise add the expense
 *     twice. Each change carries a key (e.g. the id of the draft being saved,
 *     or the version of the entry being edited); a key that is already on its
 *     way, or already saved, is ignored.
 *  2. At most 20 changes a minute per browser tab, so a stuck button or a UI
 *     loop can't burn through the project's daily write quota. People never
 *     get near it in normal use; when it trips, nothing is sent and the form
 *     stays open with what was typed.
 *
 * Background writes (the one-time totals upgrade, creating your profile,
 * moving v1 data) don't go through here.
 */

/** Thrown, before anything is sent, when this tab is sending changes too fast. */
export class WriteLimitError extends Error {
  readonly code = 'hisaab/too-fast';
  constructor(readonly retryAfterMs: number) {
    super('Too many changes in a short time');
    this.name = 'WriteLimitError';
  }
}

export const WRITES_PER_MINUTE = 20;
let limiter = createRateLimiter({ max: WRITES_PER_MINUTE, windowMs: 60_000 });

/** Keys on their way to the server, and keys the server has accepted. */
const inFlight = new Set<string>();
const saved = new Set<string>();
const usePending = create<{ keys: ReadonlySet<string> }>(() => ({ keys: new Set() }));
const publish = () => usePending.setState({ keys: new Set(inFlight) });

/**
 * Sends one change and returns its promise (the caller reports failures), or
 * null, sending nothing, if a change with the same key is already on its way
 * or saved. Throws WriteLimitError, sending nothing, when over the limit.
 * `key` null: no duplicate check, only the limit.
 */
export function guardWrite<T>(key: string | null, send: () => Promise<T>): Promise<T> | null {
  if (key !== null && (inFlight.has(key) || saved.has(key))) return null;
  if (!limiter.take()) throw new WriteLimitError(limiter.retryAfter());
  const p = send();
  if (key !== null) {
    inFlight.add(key);
    publish();
    p.then(
      () => void saved.add(key),
      () => {}, // refused: the same change may be tried again
    ).finally(() => {
      inFlight.delete(key);
      publish();
    });
  }
  return p;
}

/** True while a change with this key is on its way to the server (to disable its button). */
export function useWritePending(key: string | null | undefined): boolean {
  return usePending((s) => key != null && s.keys.has(key));
}

/**
 * A new id each time a form is opened: the key for "this draft". Submitting
 * the same draft twice is then recognised as a duplicate, while opening the
 * form again starts a new one.
 */
export function useDraftId(open: boolean): string {
  const [draft, setDraft] = useState(() => ({ open, id: newId() }));
  if (draft.open !== open) {
    const next = { open, id: open ? newId() : draft.id };
    setDraft(next);
    return next.id;
  }
  return draft.id;
}

/** For tests: forget every key and start the limit afresh (on the given clock). */
export function resetWriteGuard(now?: () => number) {
  limiter = createRateLimiter({ max: WRITES_PER_MINUTE, windowMs: 60_000, now });
  inFlight.clear();
  saved.clear();
  publish();
}
