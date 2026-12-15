import type { ReactNode } from 'react';
import { LazyMotion, MotionConfig } from 'motion/react';

const loadFeatures = () => import('./features').then((m) => m.default);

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
