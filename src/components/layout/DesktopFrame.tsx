import type { ReactNode } from 'react';
import { cx } from '../ui/styles';

/**
 * The desktop grid: rail · centre · (optional) panel, at most 1600px wide.
 * Past 1600px the page sits on a slightly darker "desk", like a ledger on a
 * table. Shared by the main screen and its loading state, so nothing moves
 * when data arrives.
 */
export function DesktopFrame({ withPanel, children }: { withPanel: boolean; children: ReactNode }) {
  return (
    <div className="min-h-dvh bg-desk">
      <div
        className={cx(
          'mx-auto grid min-h-dvh max-w-[1600px] bg-bg min-[1600px]:border-x min-[1600px]:border-line',
          withPanel
            ? 'grid-cols-[240px_minmax(0,1fr)_320px] xl:grid-cols-[260px_minmax(0,1fr)_340px]'
            : 'grid-cols-[240px_minmax(0,1fr)] xl:grid-cols-[260px_minmax(0,1fr)]',
        )}
      >
        {children}
      </div>
    </div>
  );
}
