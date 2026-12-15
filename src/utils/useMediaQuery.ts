import { useCallback, useSyncExternalStore } from 'react';

/** Tailwind's `lg` breakpoint: the three-zone desktop layout starts here. */
export const DESKTOP_QUERY = '(min-width: 64rem)';

/**
 * Whether the viewport matches a media query, kept up to date on resize.
 * Read synchronously on the first render, so the right layout paints the
 * first time (no flash of the phone layout on a desktop, no layout shift).
 */
export function useMediaQuery(query: string): boolean {
  const subscribe = useCallback(
    (onChange: () => void) => {
      const mql = window.matchMedia(query);
      mql.addEventListener('change', onChange);
      return () => mql.removeEventListener('change', onChange);
    },
    [query],
  );
  return useSyncExternalStore(
    subscribe,
    () => window.matchMedia(query).matches,
    () => false,
  );
}
