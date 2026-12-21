/*
 * Loading placeholders in the shape of the real screens. Each block uses the
 * same boxes and line heights as the component it stands in for, so content
 * replaces it without anything below moving (no layout shift). All of them
 * are aria-hidden; the screen that shows them announces "Loading…" once.
 */
import { Header } from './Header';
import { DesktopFrame } from './layout/DesktopFrame';
import { CENTRE, COLUMN } from './layout/widths';
import { Rail } from './layout/Rail';
import { Skeleton } from './ui/Skeleton';
import { card, cx } from './ui/styles';
import { DESKTOP_QUERY, useMediaQuery } from '../utils/useMediaQuery';

const noop = () => {};

/** Stand-in for GroupHeader: name, meta line, the big amount, two actions. */
export function GroupCardSkeleton() {
  return (
    <div aria-hidden className={cx(card, '@container relative mx-4 overflow-hidden p-5')}>
      <div className="flex items-start gap-2">
        <div className="min-w-0 flex-1">
          <div className="flex h-[2.125rem] items-center">
            <Skeleton className="h-6 w-40" />
          </div>
          <div className="flex h-5 items-center">
            <Skeleton className="h-3.5 w-32" />
          </div>
        </div>
        <span className="-mt-1 -mr-2 size-10 shrink-0" />
      </div>
      <div className="@lg:flex @lg:items-end @lg:justify-between @lg:gap-6">
        <AmountSkeleton />
        <div className="mt-5 grid grid-cols-2 gap-2 @lg:flex">
          <Skeleton className="h-9 rounded-md @lg:w-28" />
          <Skeleton className="h-9 rounded-md @lg:w-36" />
        </div>
      </div>
    </div>
  );
}

/** "You are owed" + the big amount, while a group's expenses load. */
export function AmountSkeleton() {
  return (
    <div aria-hidden className="mt-5">
      <div className="flex h-6 items-center">
        <Skeleton className="h-4 w-24" />
      </div>
      {/* text-display is 44px at line-height 1.05 */}
      <div className="mt-1 flex h-[2.8875rem] items-center">
        <Skeleton className="h-9 w-44" />
      </div>
    </div>
  );
}

const ROW_WIDTHS = ['w-2/5', 'w-1/2', 'w-1/3', 'w-2/5', 'w-1/2'];

/** Stand-in for HistoryList: a day label and a card of rows. */
export function HistorySkeleton({ rows = 4 }: { rows?: number }) {
  return (
    <div aria-hidden className="space-y-5 px-4">
      <div>
        <div className="mb-2 flex h-4 items-center px-1">
          <Skeleton className="h-3 w-14" />
        </div>
        <div className={cx(card, 'divide-y divide-line')}>
          {ROW_WIDTHS.slice(0, rows).map((w, i) => (
            <div key={i} className="flex items-center gap-3 py-3 pr-4 pl-4">
              <Skeleton className="size-10 shrink-0 rounded-md" />
              <div className="min-w-0 flex-1">
                <div className="flex h-6 items-center">
                  <Skeleton className={cx('h-4', w)} />
                </div>
                <div className="flex h-4 items-center">
                  <Skeleton className="h-3 w-3/5" />
                </div>
              </div>
              <div className="flex h-10 flex-col items-end justify-center gap-1.5">
                <Skeleton className="h-2.5 w-12" />
                <Skeleton className="h-4 w-16" />
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

/** Stand-in for BalancesList: Settle up cards, then everyone's balance. */
export function BalancesSkeleton() {
  return (
    <div aria-hidden className="space-y-6 px-4">
      <div>
        <div className="mb-2 flex h-7 items-center">
          <Skeleton className="h-4 w-24" />
        </div>
        <div className="@container space-y-2">
          {[0, 1].map((i) => (
            // A settle card is 68px tall; 84px in a narrow list, where it wraps to two lines.
            <div
              key={i}
              className="flex h-[4.25rem] items-center gap-3 rounded-md bg-surface-2/70 p-3 @max-xs:h-[5.25rem]"
            >
              <Skeleton className="size-7 rounded-full" onTint />
              <Skeleton className="size-7 rounded-full" onTint />
              <div className="min-w-0 flex-1 space-y-2">
                <Skeleton className="h-3.5 w-3/4" onTint />
                <Skeleton className="h-4 w-1/3" onTint />
              </div>
            </div>
          ))}
        </div>
      </div>
      <div>
        <div className="mb-2 flex h-7 items-center">
          <Skeleton className="h-4 w-20" />
        </div>
        <div className={cx(card, 'divide-y divide-line')}>
          {[0, 1, 2].map((i) => (
            <div key={i} className="flex items-center gap-3 px-4 py-3">
              <Skeleton className="size-9 shrink-0 rounded-full" />
              <Skeleton className="h-4 w-24" />
              <Skeleton className="ml-auto h-4 w-16" />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

/** Stand-in for the phone's row of group chips. */
function ChipsSkeleton() {
  return (
    <div aria-hidden className="flex gap-2 overflow-hidden px-4 py-3">
      <Skeleton className="h-9 w-28 shrink-0" />
      <Skeleton className="h-9 w-24 shrink-0" />
      <Skeleton className="h-9 w-20 shrink-0" />
    </div>
  );
}

/** Phone: everything under the header while groups load (Balances tab first, as on arrival). */
export function PhoneHomeSkeleton() {
  return (
    <>
      <ChipsSkeleton />
      <GroupCardSkeleton />
      <Skeleton className="mx-4 mt-5 mb-4 h-12 rounded-md" />
      <BalancesSkeleton />
    </>
  );
}

/** Desktop centre column while groups load: the group card and History. */
export function DesktopCentreSkeleton() {
  return (
    <>
      <div className="mt-3">
        <GroupCardSkeleton />
      </div>
      <HistoryHeadingSkeleton />
      <HistorySkeleton />
    </>
  );
}

/** Same box as the centre's "History · n entries" heading row. */
export function HistoryHeadingSkeleton() {
  return (
    <div aria-hidden className="mx-4 mt-8 mb-3 flex h-7 items-center">
      <Skeleton className="h-4 w-20" />
    </div>
  );
}

/** Desktop right panel while groups load: the Add expense button and balances. */
export function SidePanelSkeleton() {
  return (
    <div aria-hidden className="sticky top-0 h-dvh self-start overflow-hidden border-l border-line">
      <div className="space-y-6 px-1 pt-7 pb-10">
        <div className="px-4">
          <Skeleton className="h-12 w-full rounded-md" />
        </div>
        <BalancesSkeleton />
      </div>
    </div>
  );
}

/**
 * The whole main screen in its loading shape, for the moment before the saved
 * sign-in is restored. Same header / rail as the real screen, but inert: it
 * can't be used until the app knows who you are.
 */
export function LoadingShell({ label }: { label: string }) {
  const desktop = useMediaQuery(DESKTOP_QUERY);
  const status = (
    <p className="sr-only" role="status">
      {label}
    </p>
  );
  // The status sits outside the inert part, which screen readers skip.
  if (desktop) {
    return (
      <>
        {status}
        <div inert>
          <DesktopFrame withPanel>
            <Rail activeId={null} loading onNewGroup={noop} onProfile={noop} />
            <main className="min-w-0">
              <div className={CENTRE}>
                <DesktopCentreSkeleton />
              </div>
            </main>
            <SidePanelSkeleton />
          </DesktopFrame>
        </div>
      </>
    );
  }
  return (
    <>
      {status}
      <div inert className="min-h-dvh">
        <Header onProfile={noop} />
        <main className={COLUMN}>
          <PhoneHomeSkeleton />
        </main>
      </div>
    </>
  );
}
