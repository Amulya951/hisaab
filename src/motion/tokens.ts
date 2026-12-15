/**
 * Motion timing, in one place. The rules (from the redesign brief):
 * - 150–250ms for UI feedback; up to 400ms only for the add-expense sheet
 *   morph and the settled stamp. Nothing slower.
 * - Animate transform and opacity only.
 * - prefers-reduced-motion: reduce means instant, not slow (see MotionRoot,
 *   the @media rule in index.css and theme.ts).
 * The CSS animations in index.css (stamp, balance bars) use the same numbers.
 */

/** Fast start, soft landing: things arrive quickly and settle. */
export const EASE_OUT: [number, number, number, number] = [0.22, 1, 0.36, 1];
export const EASE_OUT_CSS = 'cubic-bezier(0.22, 1, 0.36, 1)';

/** Seconds, for motion's API. */
export const DUR = {
  fast: 0.15,
  base: 0.2,
  slow: 0.25,
  /** Sheet morph and stamp only. */
  morph: 0.4,
} as const;

/** NumberFlow (rolling digits) timings, in ms. */
export const ROLL = {
  transformTiming: { duration: 250, easing: EASE_OUT_CSS },
  spinTiming: { duration: 250, easing: EASE_OUT_CSS },
  opacityTiming: { duration: 150, easing: 'ease-out' },
} as const;
