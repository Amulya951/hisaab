import { useState } from 'react';
import { ChevronDown, CloudUpload, Pencil, Trash2 } from 'lucide-react';
import type { Entry, Expense, Settlement } from '../types';
import { formatINR } from '../lib/money';
import { removeEntry } from '../firebase/actions';
import type { GroupView } from '../store/useGroupView';
import { dayLabel, timeLabel } from '../utils/date';
import { ExpenseForm } from './ExpenseForm';
import { ConfirmDialog } from './ui/ConfirmDialog';
import { EmptyState } from './ui/EmptyState';
import { toast } from './ui/Toast';
import { btn, card, cx } from './ui/styles';

/**
 * All expenses + payments in the group, newest first, grouped by day.
 * Everyone sees everything; edit/remove is offered only to whoever added an
 * entry, and to the host (the server rules enforce the same).
 */
export function HistoryList({ view }: { view: GroupView }) {
  const [toRemove, setToRemove] = useState<Entry | null>(null);
  const [editing, setEditing] = useState<Expense | null>(null);

  if (view.entries.length === 0) {
    return (
      <EmptyState emoji="📭" title="Nothing here yet">
        Expenses and payments anyone in the group records will show up here, newest first.
      </EmptyState>
    );
  }

  // Entries are already newest-first, so consecutive runs share a day.
  const sections: { label: string; items: Entry[] }[] = [];
  for (const e of view.entries) {
    const label = dayLabel(e.createdAt);
    const last = sections[sections.length - 1];
    if (last?.label === label) last.items.push(e);
    else sections.push({ label, items: [e] });
  }

  const confirmRemove = () => {
    if (!toRemove) return;
    removeEntry(view.group, toRemove);
    toast(toRemove.kind === 'expense' ? `Deleted "${toRemove.description}"` : 'Payment deleted');
    setToRemove(null);
  };

  const removerNote =
    toRemove && toRemove.createdBy && toRemove.createdBy !== view.uid ? ` It was added by ${view.addedBy(toRemove)}.` : '';

  return (
    <div className="space-y-5 px-4">
      {sections.map((s) => (
        <section key={s.label}>
          <h3 className="mb-2 px-1 text-xs font-semibold uppercase tracking-wider text-muted">{s.label}</h3>
          <ul className={cx(card, 'divide-y divide-line overflow-hidden')}>
            {s.items.map((e) =>
              e.kind === 'expense' ? (
                <ExpenseItem
                  key={e.id}
                  expense={e}
                  view={view}
                  onEdit={() => setEditing(e)}
                  onDelete={() => setToRemove(e)}
                />
              ) : (
                <SettlementItem key={e.id} settlement={e} view={view} onDelete={() => setToRemove(e)} />
              ),
            )}
          </ul>
        </section>
      ))}

      <ExpenseForm open={editing !== null} onClose={() => setEditing(null)} view={view} editing={editing} />

      <ConfirmDialog
        open={toRemove !== null}
        title={toRemove?.kind === 'settlement' ? 'Delete this payment?' : 'Delete this expense?'}
        message={
          toRemove && (
            <>
              {toRemove.kind === 'expense' ? (
                <>
                  <strong className="text-ink">{toRemove.description}</strong> ({formatINR(toRemove.amount)})
                </>
              ) : (
                <>
                  <strong className="text-ink">
                    {view.nameOf(toRemove.from)} → {view.nameOf(toRemove.to)}
                  </strong>{' '}
                  ({formatINR(toRemove.amount)})
                </>
              )}{' '}
              will be removed for everyone in the group and balances recalculated.{removerNote}
            </>
          )
        }
        onConfirm={confirmRemove}
        onCancel={() => setToRemove(null)}
      />
    </div>
  );
}

/** Pulls a leading emoji (e.g. from the "🍕 Food" quick chips) out to use as the row icon. */
function splitEmoji(text: string): { icon: string; label: string } {
  const m = text.match(/^(\p{Extended_Pictographic}️?)\s*(.*)$/u);
  return m ? { icon: m[1]!, label: m[2] || text } : { icon: '🧾', label: text };
}

/** Small "not uploaded yet" marker for entries saved offline. */
function Unsynced({ view, id }: { view: GroupView; id: string }) {
  if (!view.pendingIds.has(id)) return null;
  return (
    <span className="ml-1 inline-flex items-center gap-0.5 align-middle text-[10px] text-muted" title="Saved on this device, not synced yet">
      <CloudUpload className="size-3" aria-hidden />
      <span className="sr-only">not synced yet</span>
    </span>
  );
}

function ExpenseItem({
  expense: e,
  view,
  onEdit,
  onDelete,
}: {
  expense: Expense;
  view: GroupView;
  onEdit: () => void;
  onDelete: () => void;
}) {
  const [open, setOpen] = useState(false);
  const { icon, label } = splitEmoji(e.description);
  const people = Object.keys(e.shares).length;
  const canEdit = view.canEdit(e);
  const addedBy = view.addedBy(e);

  // My stake: what I paid minus my share.
  const paidByMe = e.paidBy === view.meId;
  const myShare = e.shares[view.meId] ?? 0;
  const net = (paidByMe ? e.amount : 0) - myShare;
  const involved = paidByMe || myShare > 0;

  return (
    <li>
      <div className="flex items-center gap-3 py-3 pr-1 pl-4">
        <button
          type="button"
          className="flex min-w-0 flex-1 items-center gap-3 text-left"
          onClick={() => setOpen((o) => !o)}
          aria-expanded={open}
        >
          <span className="flex size-10 shrink-0 items-center justify-center rounded-2xl bg-surface-2 text-lg" aria-hidden>
            {icon}
          </span>
          <span className="min-w-0 flex-1">
            <span className="block truncate font-medium">
              {label}
              <Unsynced view={view} id={e.id} />
            </span>
            <span className="block truncate text-xs text-muted">
              {view.nameOf(e.paidBy)} paid {formatINR(e.amount)} ·{' '}
              {e.splitMode === 'exact' ? 'exact split' : `${people} ${people === 1 ? 'way' : 'ways'}`}
            </span>
          </span>
          <span className="shrink-0 text-right">
            {net !== 0 ? (
              <>
                <span className={cx('block text-[11px]', net > 0 ? 'text-pos' : 'text-neg')}>
                  {net > 0 ? 'you lent' : 'you borrowed'}
                </span>
                <span className={cx('block text-sm font-semibold tabular-nums', net > 0 ? 'text-pos' : 'text-neg')}>
                  {formatINR(Math.abs(net))}
                </span>
              </>
            ) : (
              <span className="text-xs text-muted">{involved ? 'just you' : 'not involved'}</span>
            )}
          </span>
          <ChevronDown className={cx('size-4 shrink-0 text-muted transition', open && 'rotate-180')} aria-hidden />
        </button>
        {canEdit && (
          <button type="button" className={btn.icon} onClick={onDelete} aria-label={`Delete ${e.description}`}>
            <Trash2 className="size-4" />
          </button>
        )}
      </div>

      {open && (
        <div className="animate-fade bg-surface-2/50 px-4 py-3 text-sm">
          <ul className="space-y-1">
            {Object.entries(e.shares).map(([id, share]) => (
              <li key={id} className="flex justify-between">
                <span className="text-muted">{view.nameOf(id)}</span>
                <span className="tabular-nums">{formatINR(share)}</span>
              </li>
            ))}
          </ul>
          <div className="mt-3 flex items-center justify-between gap-2">
            <p className="text-xs text-muted">
              {addedBy ? `Added by ${addedBy}` : 'Added'} at {timeLabel(e.createdAt)}
              {e.updatedAt && e.updatedAt - e.createdAt > 60_000 ? ' · edited' : ''}
            </p>
            {canEdit && (
              <button type="button" className={btn.small} onClick={onEdit}>
                <Pencil className="size-3.5" /> Edit
              </button>
            )}
          </div>
        </div>
      )}
    </li>
  );
}

function SettlementItem({ settlement: s, view, onDelete }: { settlement: Settlement; view: GroupView; onDelete: () => void }) {
  const me = view.meId;
  const mine = s.to === me ? 'you received' : s.from === me ? 'you paid' : null;
  const addedBy = view.addedBy(s);
  return (
    <li className="flex items-center gap-3 py-3 pr-1 pl-4">
      <span className="flex size-10 shrink-0 items-center justify-center rounded-2xl bg-accent/15 text-lg" aria-hidden>
        🤝
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate font-medium">
          {view.nameOf(s.from)} paid {s.to === me ? 'you' : view.nameOf(s.to)}
          <Unsynced view={view} id={s.id} />
        </span>
        <span className="block truncate text-xs text-muted">
          Payment · {timeLabel(s.createdAt)}
          {addedBy && addedBy !== 'You' ? ` · added by ${addedBy}` : ''}
        </span>
      </span>
      <span className="shrink-0 text-right">
        {mine && <span className="block text-[11px] text-muted">{mine}</span>}
        <span className="block text-sm font-semibold tabular-nums">{formatINR(s.amount)}</span>
      </span>
      {view.canEdit(s) && (
        <button type="button" className={btn.icon} onClick={onDelete} aria-label="Delete payment">
          <Trash2 className="size-4" />
        </button>
      )}
    </li>
  );
}
