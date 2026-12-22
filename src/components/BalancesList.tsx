import { useState } from 'react';
import { Plus, ReceiptText } from 'lucide-react';
import type { Transfer } from '../types';
import type { GroupView } from '../store/useGroupView';
import { SettlementCard } from './SettlementCard';
import { SettleUpSheet } from './SettleUpSheet';
import { Avatar } from './ui/Avatar';
import { EmptyState } from './ui/EmptyState';
import { Money } from './ui/Money';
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

  if (view.entryCount === 0) {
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
  // People who have gone show up only while they still owe or are owed something.
  const people = view.moneyMembers;
  // Bars are drawn relative to the largest balance either way.
  const largest = Math.max(0, ...people.map((m) => Math.abs(balances[m.id] ?? 0)));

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
              <p className="text-sm text-muted">
                {view.waiting.length === 0
                  ? 'Nobody owes anybody in this group.'
                  : `Once ${view.waiting.length === 1 ? 'a payment is' : `${view.waiting.length} payments are`} confirmed, nobody owes anybody.`}
              </p>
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
          {people.map((m, i) => {
            const b = balances[m.id] ?? 0;
            return (
              <li key={m.id} className="flex items-center gap-3 px-4 py-3">
                <Avatar id={m.id} name={view.fullNameOf(m.id)} />
                <span className="min-w-0 flex-1">
                  <span className="flex items-center gap-2">
                    <span className="truncate font-medium">{view.nameOf(m.id)}</span>
                    {view.goneLabel(m.id) && (
                      <span className="shrink-0 rounded-sm bg-surface-2 px-1.5 text-xs text-muted">
                        {view.goneLabel(m.id)}
                      </span>
                    )}
                  </span>
                  <BalanceBar balance={b} largest={largest} index={i} />
                </span>
                {/* min-w-24: the same width on every row, so the bars share one centre axis */}
                <span
                  className={cx(
                    'min-w-24 shrink-0 text-right text-sm',
                    b > 0 ? 'text-pos' : b < 0 ? 'text-neg' : 'text-muted',
                  )}
                >
                  {b === 0 ? (
                    'settled up'
                  ) : (
                    <>
                      <span className="block text-xs uppercase tracking-wide opacity-80">
                        {b > 0 ? 'gets back' : 'owes'}
                      </span>
                      <Money paise={Math.abs(b)} className="font-semibold tabular-nums" />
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

/**
 * A slim bar from a centre axis: right and green for "gets back", left and
 * red for "owes", length relative to the largest balance in the group. It
 * repeats the words next to it, so screen readers skip it. Grows from the
 * axis on mount, 30ms apart down the list (capped at 8 rows), and glides
 * to a new length when balances change: transform only (index.css).
 */
function BalanceBar({ balance, largest, index }: { balance: number; largest: number; index: number }) {
  const ratio = largest > 0 ? Math.abs(balance) / largest : 0;
  return (
    <span aria-hidden className="relative mt-1.5 block h-1.5">
      <span className="absolute inset-x-0 top-1/2 h-px -translate-y-1/2 bg-line" />
      {balance !== 0 && (
        <span
          className={cx(
            'balance-bar absolute top-0 h-full w-1/2',
            balance > 0 ? 'left-1/2 origin-left rounded-r-full bg-pos' : 'right-1/2 origin-right rounded-l-full bg-neg',
          )}
          style={{ transform: `scaleX(${ratio})`, animationDelay: `${Math.min(index, 7) * 30}ms` }}
        />
      )}
      <span className="absolute top-1/2 left-1/2 h-2.5 w-px -translate-1/2 bg-line-strong" />
    </span>
  );
}
