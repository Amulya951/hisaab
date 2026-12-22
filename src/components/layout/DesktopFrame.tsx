import type { ReactNode } from 'react';
import { cx } from '../ui/styles';

/**
 * The desktop grid: rail · centre · (optional) panel, across the whole
 * window. The rail and panel widen a little on big displays and the centre
 * takes the rest, so no screen is left with empty bands at the sides. Shared
 * by the main screen and its loading state, so nothing moves when data arrives.
 */
export function DesktopFrame({ withPanel, children }: { withPanel: boolean; children: ReactNode }) {
  return (
    <div
      className={cx(
        'grid min-h-dvh bg-bg',
        withPanel
          ? 'grid-cols-[240px_minmax(0,1fr)_320px] xl:grid-cols-[260px_minmax(0,1fr)_340px] 2xl:grid-cols-[clamp(260px,14vw,340px)_minmax(0,1fr)_clamp(340px,22vw,480px)]'
          : 'grid-cols-[240px_minmax(0,1fr)] xl:grid-cols-[260px_minmax(0,1fr)] 2xl:grid-cols-[clamp(260px,14vw,340px)_minmax(0,1fr)]',
      )}
    >
      {children}
    </div>
  );
}
