import type { ReactNode } from 'react';
import { LazyMotion, MotionConfig } from 'motion/react';

/**
 * Resolves at the first touch, click or key press, or a moment after the page has loaded,
 * whichever comes first. Fetching the animation engine during start-up made it compete with the
 * app itself on a slow phone connection, yet nothing animates until the person does something.
 * The first press starts the fetch ahead of the click it belongs to, and the offline cache
 * (filled on the first visit) answers it in milliseconds.
 */
function firstInputOrSettled(): Promise<void> {
  return new Promise((resolve) => {
    const inputs = ['pointerdown', 'keydown', 'touchstart'] as const;
    let timer = 0;
    const go = () => {
      clearTimeout(timer);
      inputs.forEach((t) => window.removeEventListener(t, go, true));
      window.removeEventListener('load', settle);
      resolve();
    };
    const settle = () => (timer = window.setTimeout(go, 2500));
    inputs.forEach((t) => window.addEventListener(t, go, { capture: true, passive: true }));
    if (document.readyState === 'complete') settle();
    else window.addEventListener('load', settle, { once: true });
  });
}

const loadFeatures = () =>
  firstInputOrSettled()
    .then(() => import('./features'))
    .then((m) => m.default);

/**
 * Wraps the app once. `strict` makes using the full-size `motion.*`
 * components an error, so only the small `m.*` ones are used and the engine
 * arrives lazily. reducedMotion="user": with the OS setting on, transform
 * and layout animations become instant (components also skip their opacity
 * fades in that case).
 */
export function MotionRoot({ children }: { children: ReactNode }) {
  return (
    <LazyMotion features={loadFeatures} strict>
      <MotionConfig reducedMotion="user">{children}</MotionConfig>
    </LazyMotion>
  );
}
