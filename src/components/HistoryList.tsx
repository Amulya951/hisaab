import { useState } from 'react';
import { ChevronDown, Trash2 } from 'lucide-react';
import { ME_ID, type Entry, type Expense, type Settlement } from '../types';
import { formatINR } from '../lib/money';
import { useHisaab } from '../store/useHisaab';
import type { GroupView } from '../store/useGroupView';
import { dayLabel, timeLabel } from '../utils/date';
import { ConfirmDialog } from './ui/ConfirmDialog';
import { EmptyState } from './ui/EmptyState';
import { toast } from './ui/Toast';
import { btn, card, cx } from './ui/styles';

/** All expenses + settlements in the group, newest first, grouped by day. */
export function HistoryList({ view }: { view: GroupView }) {
  const deleteEntry = useHisaab((s) => s.deleteEntry);
  const [pending, setPending] = useState<Entry | null>(null);

  if (view.entries.length === 0) {
    return (
      <EmptyState emoji="📭" title="Nothing here yet">
        Expenses and payments you record will show up here, newest first.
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

  const confirmDelete = () => {
    if (!pending) return;
    deleteEntry(pending.id);
    toast(pending.kind === 'expense' ? `Deleted "${pending.description}"` : 'Payment deleted');
    setPending(null);
  };

  return (
    <div className="space-y-5 px-4">
      {sections.map((s) => (
        <section key={s.label}>
          <h3 className="mb-2 px-1 text-xs font-semibold uppercase tracking-wider text-muted">{s.label}</h3>
          <ul className={cx(card, 'divide-y divide-line overflow-hidden')}>
            {s.items.map((e) =>
              e.kind === 'expense' ? (
                <ExpenseItem key={e.id} expense={e} view={view} onDelete={() => setPending(e)} />
              ) : (
                <SettlementItem key={e.id} settlement={e} view={view} onDelete={() => setPending(e)} />
              ),
            )}
          </ul>
        </section>
      ))}

      <ConfirmDialog
        open={pending !== null}
        title={pending?.kind === 'settlement' ? 'Delete this payment?' : 'Delete this expense?'}
        message={
          pending && (
            <>
              {pending.kind === 'expense' ? (
                <>
                  <strong className="text-ink">{pending.description}</strong> ({formatINR(pending.amount)})
                </>
              ) : (
                <>
                  <strong className="text-ink">
                    {view.nameOf(pending.from)} → {view.nameOf(pending.to)}
                  </strong>{' '}
                  ({formatINR(pending.amount)})
                </>
              )}{' '}
              will be removed and balances recalculated. This can't be undone.
            </>
          )
        }
        onConfirm={confirmDelete}
        onCancel={() => setPending(null)}
      />
    </div>
  );
}

/** Pulls a leading emoji (e.g. from the "🍕 Food" quick chips) out to use as the row icon. */
function splitEmoji(text: string): { icon: string; label: string } {
  const m = text.match(/^(\p{Extended_Pictographic}️?)\s*(.*)$/u);
  return m ? { icon: m[1]!, label: m[2] || text } : { icon: '🧾', label: text };
}

function ExpenseItem({ expense: e, view, onDelete }: { expense: Expense; view: GroupView; onDelete: () => void }) {
  const [open, setOpen] = useState(false);
  const { icon, label } = splitEmoji(e.description);
  const people = Object.keys(e.shares).length;

  // My stake: what I paid minus my share.
  const paidByMe = e.paidBy === ME_ID;
  const myShare = e.shares[ME_ID] ?? 0;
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
            <span className="block truncate font-medium">{label}</span>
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
        <button type="button" className={btn.icon} onClick={onDelete} aria-label={`Delete ${e.description}`}>
          <Trash2 className="size-4" />
        </button>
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
          <p className="mt-2 text-xs text-muted">Added at {timeLabel(e.createdAt)}</p>
        </div>
      )}
    </li>
  );
}

function SettlementItem({ settlement: s, view, onDelete }: { settlement: Settlement; view: GroupView; onDelete: () => void }) {
  const mine = s.to === ME_ID ? 'you received' : s.from === ME_ID ? 'you paid' : null;
  return (
    <li className="flex items-center gap-3 py-3 pr-1 pl-4">
      <span className="flex size-10 shrink-0 items-center justify-center rounded-2xl bg-accent/15 text-lg" aria-hidden>
        🤝
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate font-medium">
          {view.nameOf(s.from)} paid {view.nameOf(s.to)}
        </span>
        <span className="block text-xs text-muted">Settlement · {timeLabel(s.createdAt)}</span>
      </span>
      <span className="shrink-0 text-right">
        {mine && <span className="block text-[11px] text-muted">{mine}</span>}
        <span className="block text-sm font-semibold tabular-nums">{formatINR(s.amount)}</span>
      </span>
      <button type="button" className={btn.icon} onClick={onDelete} aria-label="Delete payment">
        <Trash2 className="size-4" />
      </button>
    </li>
  );
}
