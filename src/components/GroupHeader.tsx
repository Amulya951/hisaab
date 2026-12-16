import { Copy, MoreHorizontal, UserPlus } from 'lucide-react';
import { totalSpent } from '../lib/balances';
import type { GroupView } from '../store/useGroupView';
import { AmountSkeleton } from './Skeletons';
import { Money } from './ui/Money';
import { Avatar } from './ui/Avatar';
import { btn, card, cx } from './ui/styles';

interface Props {
  view: GroupView;
  onMembers: () => void;
  onCopySummary: () => void;
  onOptions: () => void;
  /** The group is known but its expenses are still arriving: show bars, not "Nothing yet · ₹0". */
  loading?: boolean;
}

/**
 * Top card for the active group: my overall position + quick actions.
 * A container query lays the amount and the actions side by side once the
 * card is wide enough (desktop centre column); phones keep them stacked.
 * Faint ledger ruling behind it (.ledger-ruled in index.css).
 */
export function GroupHeader({ view, onMembers, onCopySummary, onOptions, loading = false }: Props) {
  const { group, activeMembers, entries, balances } = view;
  const mine = balances[view.meId] ?? 0;
  const spent = totalSpent(entries);

  return (
    <section className={cx(card, 'ledger-ruled @container relative mx-4 overflow-hidden p-5')}>
      <div className="relative flex items-start gap-2">
        <div className="min-w-0 flex-1">
          <h2 className="truncate font-display text-xl font-medium">{group.name}</h2>
          <p className="text-sm text-muted">
            {activeMembers.length} {activeMembers.length === 1 ? 'person' : 'people'}
            {spent > 0 && (
              <>
                {' · '}
                <Money paise={spent} className="tabular-nums" /> spent
              </>
            )}
            {!view.isHost && <> · host: {view.fullNameOf(group.hostMemberId)}</>}
          </p>
        </div>
        <button type="button" className={cx(btn.icon, '-mt-1 -mr-2')} onClick={onOptions} aria-label="Group options">
          <MoreHorizontal className="size-5" />
        </button>
      </div>

      <div className="@lg:flex @lg:items-end @lg:justify-between @lg:gap-6">
        {loading ? (
          <AmountSkeleton />
        ) : (
          <div className="relative mt-5">
            <p className="font-display text-base text-muted">
              {mine > 0 ? 'You are owed' : mine < 0 ? 'You owe' : entries.length ? 'You’re all square' : 'Nothing yet'}
            </p>
            <p
              className={cx(
                'mt-1 text-display font-semibold tabular-nums',
                mine > 0 ? 'text-pos' : mine < 0 ? 'text-neg' : 'text-ink',
              )}
            >
              <Money paise={Math.abs(mine)} />
            </p>
          </div>
        )}

        <div className="relative mt-5 grid grid-cols-2 gap-2 @lg:flex @lg:shrink-0">
          <button type="button" onClick={onMembers} className={btn.small} aria-label="Members and invites">
            {activeMembers.length > 1 ? (
              <span className="flex -space-x-1.5" aria-hidden>
                {activeMembers.slice(0, 3).map((m) => (
                  <span key={m.id} className="rounded-full ring-2 ring-surface-2">
                    <Avatar id={m.id} name={view.fullNameOf(m.id)} size="xs" />
                  </span>
                ))}
              </span>
            ) : (
              <UserPlus className="size-4" />
            )}
            <span>{activeMembers.length > 1 ? 'Members' : 'Invite'}</span>
          </button>
          <button type="button" onClick={onCopySummary} className={btn.small} disabled={entries.length === 0}>
            <Copy className="size-4" /> <span>Copy summary</span>
          </button>
        </div>
      </div>
    </section>
  );
}
