import { useState, type FormEvent } from 'react';
import type { Transfer } from '../types';
import { formatINR, paiseToInput, parseRupees } from '../lib/money';
import { addSettlement, tryWrite, writeKeys } from '../firebase/actions';
import { useDraftId, useWritePending } from '../firebase/guard';
import { canConfirm } from '../lib/payments';
import type { GroupView } from '../store/useGroupView';
import { Sheet } from './ui/Sheet';
import { toast } from './ui/Toast';
import { btn, chip, label } from './ui/styles';

interface Props {
  open: boolean;
  onClose: () => void;
  view: GroupView;
  /** Pre-fill from a suggested transfer, or null for a blank payment. */
  draft: Transfer | null;
}

/**
 * Records a repayment made outside the app (cash, UPI, bank transfer).
 * Pre-filled from a suggestion, but everything is editable, which covers
 * partial payments and payments that don't follow the suggestions.
 */
export function SettleUpSheet({ open, onClose, view, draft }: Props) {
  // One draft per opening: recording it twice (a double tap) records one payment.
  const draftId = useDraftId(open);
  const pending = useWritePending(writeKeys.newEntry(draftId));
  return (
    <Sheet
      open={open}
      onClose={onClose}
      title="Record a payment"
      footer={
        <button type="submit" form="settle-form" className={`${btn.primary} w-full`} disabled={pending}>
          Record payment
        </button>
      }
    >
      <SettleForm view={view} draft={draft} draftId={draftId} onDone={onClose} />
    </Sheet>
  );
}

function SettleForm({
  view,
  draft,
  draftId,
  onDone,
}: {
  view: GroupView;
  draft: Transfer | null;
  draftId: string;
  onDone: () => void;
}) {
  // Includes anyone who has gone but isn't settled, so their payment can still be recorded.
  const members = view.moneyMembers;
  const me = view.meId;

  // Default: the first suggested payment that involves me, else the first one, else me paying someone.
  const fallback = view.transfers.find((t) => t.from === me || t.to === me) ?? view.transfers[0];
  const [from, setFrom] = useState(draft?.from ?? fallback?.from ?? me);
  const [to, setTo] = useState(
    draft?.to ?? fallback?.to ?? members.find((m) => m.id !== (fallback?.from ?? me))?.id ?? me,
  );
  const [amountStr, setAmountStr] = useState(draft ? paiseToInput(draft.amount) : '');
  const [error, setError] = useState('');

  const amount = parseRupees(amountStr);
  const suggested = view.transfers.find((t) => t.from === from && t.to === to);

  // Who will be asked whether it arrived (nobody, if I can vouch for it myself).
  const asks = from !== to && !canConfirm(view.group, { from, to }, view.uid) ? view.fullNameOf(to) : null;

  // Picking the current receiver as the payer swaps the two, instead of erroring.
  const pickFrom = (id: string) => {
    if (id === to) setTo(from);
    setFrom(id);
  };
  const pickTo = (id: string) => {
    if (id === from) setFrom(to);
    setTo(id);
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (from === to) return setError('Pick two different people.');
    // Someone can leave while this is open.
    if (![from, to].every((id) => members.some((m) => m.id === id))) return setError('Pick people who are in the group.');
    if (!amount) return setError('Enter an amount greater than ₹0.');
    const sent = tryWrite(() => addSettlement(view.group, { from, to, amount }, draftId));
    if (sent === null) return; // not sent (too fast): keep the form
    if (sent) toast(`Recorded: ${view.nameOf(from)} paid ${to === me ? 'you' : view.nameOf(to)} ${formatINR(amount)}${asks ? `. Waiting for ${asks} to confirm.` : ''}`);
    onDone();
  };

  return (
    <form id="settle-form" onSubmit={submit} className="space-y-6" noValidate>
      <fieldset>
        <legend className={label}>Who paid</legend>
        <div className="flex flex-wrap gap-2">
          {members.map((m) => (
            <button key={m.id} type="button" aria-pressed={from === m.id} className={chip(from === m.id)} onClick={() => pickFrom(m.id)}>
              {view.nameOf(m.id)}
            </button>
          ))}
        </div>
      </fieldset>

      <fieldset>
        <legend className={label}>Paid to</legend>
        <div className="flex flex-wrap gap-2">
          {members.map((m) => (
            <button key={m.id} type="button" aria-pressed={to === m.id} className={chip(to === m.id)} onClick={() => pickTo(m.id)}>
              {view.nameOf(m.id)}
            </button>
          ))}
        </div>
      </fieldset>

      <div>
        <label htmlFor="settle-amount" className={label}>
          Amount
        </label>
        <div className="flex items-baseline gap-1 rounded-md border border-line-strong bg-surface px-4 py-3 focus-within:border-accent focus-within:ring-1 focus-within:ring-accent">
          <span className="text-xl font-medium text-muted">₹</span>
          <input
            id="settle-amount"
            value={amountStr}
            onChange={(e) => {
              setAmountStr(e.target.value);
              setError('');
            }}
            inputMode="decimal"
            placeholder="0"
            autoComplete="off"
            autoFocus={!draft}
            className="w-full bg-transparent text-xl font-semibold tabular-nums outline-none placeholder:text-muted/40"
          />
        </div>
        {suggested && suggested.amount !== amount && (
          <button
            type="button"
            className="mt-2 rounded-sm text-sm font-medium text-pos underline-offset-2 transition hover:underline active:opacity-70"
            onClick={() => setAmountStr(paiseToInput(suggested.amount))}
          >
            Use full amount owed: {formatINR(suggested.amount)}
          </button>
        )}
        {asks && (
          <p className="mt-3 text-sm text-muted">
            {asks} will be asked to confirm it arrived. Until then it shows as waiting.
          </p>
        )}
        {error && (
          <p className="mt-2 text-sm text-danger" role="alert">
            {error}
          </p>
        )}
      </div>
    </form>
  );
}
