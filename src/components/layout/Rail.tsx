import { Plus } from 'lucide-react';
import { useCloud } from '../../store/useCloud';
import { usePrefs } from '../../store/usePrefs';
import { formatINR } from '../../lib/money';
import { myMemberId } from '../../lib/permissions';
import type { Group } from '../../types';
import { Avatar } from '../ui/Avatar';
import { Skeleton } from '../ui/Skeleton';
import { cx } from '../ui/styles';
import { ThemeToggle } from '../ThemeToggle';

interface Props {
  /** The group shown in the centre, or null before any group exists. */
  activeId: string | null;
  loading: boolean;
  onNewGroup: () => void;
  onProfile: () => void;
}

/**
 * Desktop left rail: the app mark, every group as a vertical list (the phone's
 * group chips), "New group", and the theme switch + account in the footer.
 * Same store actions as the phone header and chips.
 */
export function Rail({ activeId, loading, onNewGroup, onProfile }: Props) {
  const groups = useCloud((s) => s.groups);
  const user = useCloud((s) => s.user);
  const profile = useCloud((s) => (s.user ? s.profiles[s.user.uid] : undefined));
  const setActiveGroup = usePrefs((s) => s.setActiveGroup);
  const myName = profile?.name ?? user?.displayName ?? user?.email ?? '';

  return (
    <header className="sticky top-0 flex h-dvh flex-col self-start border-r border-line">
      <div className="flex items-center gap-3 px-6 pt-7 pb-6">
        {/* The user's own icon (public/icons/icon-192.png, generated from public/icon.png) */}
        <img src="/icons/icon-192.png" alt="" width={36} height={36} className="app-icon size-9" />
        <div className="leading-tight">
          <h1 className="font-display text-lg font-medium">Hisaab</h1>
          <p className="text-xs text-muted">Split without the paywall</p>
        </div>
      </div>

      <h2 id="rail-groups" className="px-6 pb-2 text-xs font-semibold uppercase tracking-wider text-muted">
        Groups
      </h2>
      {/* pt-1 keeps the first item's focus ring clear of the scroll edge */}
      <nav aria-labelledby="rail-groups" className="min-h-0 flex-1 overflow-y-auto px-3 pt-1">
        {loading ? (
          <RailGroupsSkeleton />
        ) : groups.length === 0 ? (
          <p className="px-3 py-2 text-sm text-muted">No groups yet</p>
        ) : (
          <ul className="space-y-0.5">
            {groups.map((g) => {
              const active = g.id === activeId;
              const people = g.members.filter((m) => !m.removed).length;
              return (
                <li key={g.id}>
                  <button
                    type="button"
                    aria-current={active ? 'page' : undefined}
                    onClick={() => setActiveGroup(g.id)}
                    className={cx(
                      'relative flex w-full flex-col rounded-md px-3 py-2 text-left transition active:scale-[.98]',
                      active
                        ? 'bg-surface-2 text-ink before:absolute before:inset-y-2.5 before:left-0 before:w-0.5 before:rounded-full before:bg-accent'
                        : 'text-ink hover:bg-surface-2/60',
                    )}
                  >
                    <span className={cx('truncate text-sm', active ? 'font-semibold' : 'font-medium')}>{g.name}</span>
                    <span className="truncate text-xs text-muted">
                      {people} {people === 1 ? 'person' : 'people'}
                      <MyBalance group={g} uid={user?.uid ?? null} />
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        )}

        {/* Right under the list; pinned to the bottom of the rail once the list is long enough to scroll */}
        <div className="sticky bottom-0 bg-bg pt-2 pb-4">
          <button
            type="button"
            onClick={onNewGroup}
            className="flex h-10 w-full items-center gap-2 rounded-md border border-dashed border-line-strong px-3 text-sm font-medium text-muted transition hover:bg-surface-2/60 hover:text-ink active:scale-[.98]"
          >
            <Plus className="size-4" /> New group
          </button>
        </div>
      </nav>

      <div className="space-y-1 border-t border-line px-3 pt-3 pb-4">
        <ThemeToggle variant="row" />
        {user ? (
          <button
            type="button"
            onClick={onProfile}
            className="flex w-full items-center gap-3 rounded-md px-2 py-2 text-left transition hover:bg-surface-2 active:scale-[.98]"
          >
            <Avatar id={user.uid} name={myName} size="md" photo={profile?.photo ?? null} me />
            <span className="min-w-0 flex-1 leading-tight">
              <span className="block truncate text-sm font-medium">{myName}</span>
              <span className="block text-xs text-muted">Your account</span>
            </span>
          </button>
        ) : (
          // Same height as the account row, so it doesn't push the theme row when it appears
          <div className="h-[3.25rem]" aria-hidden />
        )}
      </div>
    </header>
  );
}

/**
 * My position in a group, from its running totals (no history needed, so it
 * costs nothing beyond the group's one document). Groups that don't have
 * running totals yet show nothing until they're opened once.
 */
function MyBalance({ group, uid }: { group: Group; uid: string | null }) {
  const me = myMemberId(group, uid);
  if (!group.balances || !me) return null;
  const b = group.balances[me] ?? 0;
  return (
    <>
      {' · '}
      {b === 0 ? (
        'settled'
      ) : (
        <span className={cx('tabular-nums', b > 0 ? 'text-pos' : 'text-neg')}>
          {b > 0 ? `owed ${formatINR(b)}` : `you owe ${formatINR(-b)}`}
        </span>
      )}
    </>
  );
}

/** Rail group list while groups load: three items the size of the real ones. */
function RailGroupsSkeleton() {
  return (
    <ul aria-hidden className="space-y-0.5">
      {['w-28', 'w-24', 'w-32'].map((w) => (
        <li key={w} className="px-3 py-2">
          <div className="flex h-5 items-center">
            <Skeleton className={cx('h-3.5', w)} />
          </div>
          <div className="flex h-4 items-center">
            <Skeleton className="h-3 w-16" />
          </div>
        </li>
      ))}
    </ul>
  );
}
