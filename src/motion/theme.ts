import { flushSync } from 'react-dom';
import { EASE_OUT_CSS } from './tokens';

/**
 * Runs `apply` (the theme change) as a circular reveal spreading from the
 * toggle, using the View Transitions API: the browser snapshots the old page,
 * the new theme renders underneath, and a growing circle uncovers it. Where
 * that API is missing, or with reduced motion on, the theme simply switches.
 */
export function switchTheme(apply: () => void, from?: HTMLElement | null) {
  // Buttons' own colour transitions would fade from the old theme after the reveal has
  // finished; pause them so every colour changes at once (index.css .theme-switching).
  const root = document.documentElement;
  root.classList.add('theme-switching');
  const done = () => requestAnimationFrame(() => requestAnimationFrame(() => root.classList.remove('theme-switching')));

  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (!from || reduce || typeof document.startViewTransition !== 'function') {
    apply();
    done();
    return;
  }

  const r = from.getBoundingClientRect();
  const x = r.left + r.width / 2;
  const y = r.top + r.height / 2;
  // Far enough to reach the furthest corner of the window.
  const radius = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));

  // flushSync: the new theme must be on the page before the callback returns (App applies the
  // class in a layout effect, which flushSync runs).
  const transition = document.startViewTransition(() => flushSync(apply));
  transition.finished.finally(done);
  transition.ready
    .then(() => {
      document.documentElement.animate(
        { clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${radius}px at ${x}px ${y}px)`] },
        { duration: 250, easing: EASE_OUT_CSS, pseudoElement: '::view-transition-new(root)' },
      );
    })
    // Skipped transitions (e.g. the tab was hidden) still applied the theme.
    .catch(() => {});
}
