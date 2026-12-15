import { useState } from 'react';
import { Plus, ReceiptText } from 'lucide-react';
import type { Transfer } from '../types';
import { formatINR } from '../lib/money';
import type { GroupView } from '../store/useGroupView';
import { SettlementCard } from './SettlementCard';
import { SettleUpSheet } from './SettleUpSheet';
import { Avatar } from './ui/Avatar';
import { EmptyState } from './ui/EmptyState';
import { Stamp } from './ui/Stamp';
import { btn, card, cx } from './ui/styles';

/** Suggested payments (greedy-simplified) + everyone's net balance. */
export function BalancesList({ view, onAddExpense }: { view: GroupView; onAddExpense: () => void }) {
  const [settleOpen, setSettleOpen] = useState(false);
  const [draft, setDraft] = useState<Transfer | null>(null);

  const openSettle = (t: Transfer | null) => {
    setDraft(t);
    setSettleOpen(true);
  };

  if (view.entries.length === 0) {
    return (
      <EmptyState
        icon={ReceiptText}
        title="No expenses yet"
        action={
          <button type="button" className={btn.primary} onClick={onAddExpense}>
            <Plus className="size-5" /> Add the first expense
          </button>
        }
      >
        Add an expense and Hisaab works out who owes whom, with the fewest payments possible.
      </EmptyState>
    );
  }

  const { transfers, balances } = view;
  // Hide soft-removed members (they always have a zero balance).
  const people = view.group.members.filter((m) => !m.removed);

  return (
    <div className="space-y-6 px-4">
      <section aria-labelledby="settle-heading">
        <div className="mb-2 flex items-baseline justify-between">
          <h3 id="settle-heading" className="font-display text-lg font-medium">
            Settle up
          </h3>
          {transfers.length > 0 && (
            <span className="text-xs text-muted">
              {transfers.length} {transfers.length === 1 ? 'payment' : 'payments'} clears everything
            </span>
          )}
        </div>
        {transfers.length === 0 ? (
          <div className={cx(card, 'flex items-center gap-4 p-4')}>
            <Stamp />
            <div>
              <p className="font-semibold">All settled up</p>
              <p className="text-sm text-muted">Nobody owes anybody in this group.</p>
            </div>
          </div>
        ) : (
          <ul className="@container space-y-2">
            {transfers.map((t) => (
              <SettlementCard key={`${t.from}-${t.to}`} transfer={t} view={view} onSettle={openSettle} />
            ))}
          </ul>
        )}
      </section>

      <section aria-labelledby="bal-heading">
        <h3 id="bal-heading" className="mb-2 font-display text-lg font-medium">
          Balances
        </h3>
        <ul className={cx(card, 'divide-y divide-line')}>
          {people.map((m) => {
            const b = balances[m.id] ?? 0;
            return (
              <li key={m.id} className="flex items-center gap-3 px-4 py-3">
                <Avatar id={m.id} name={view.fullNameOf(m.id)} />
                <span className="min-w-0 flex-1 truncate font-medium">{view.nameOf(m.id)}</span>
                <span className={cx('text-right text-sm', b > 0 ? 'text-pos' : b < 0 ? 'text-neg' : 'text-muted')}>
                  {b === 0 ? (
                    'settled up'
                  ) : (
                    <>
                      <span className="block text-xs uppercase tracking-wide opacity-80">
                        {b > 0 ? 'gets back' : 'owes'}
                      </span>
                      <span className="font-semibold tabular-nums">{formatINR(Math.abs(b))}</span>
                    </>
                  )}
                </span>
              </li>
            );
          })}
        </ul>
      </section>

      <button
        type="button"
        className="mx-auto block rounded-sm text-sm font-medium text-muted underline-offset-2 transition hover:text-ink hover:underline active:opacity-70"
        onClick={() => openSettle(null)}
      >
        Record a different payment
      </button>

      <SettleUpSheet open={settleOpen} onClose={() => setSettleOpen(false)} view={view} draft={draft} />
    </div>
  );
}
