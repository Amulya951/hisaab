import { useRef, useState, type FormEvent, type KeyboardEvent } from 'react';
import { Check } from 'lucide-react';
import type { Expense, Paise, SplitMode } from '../types';
import { formatINR, paiseToInput, parseRupees } from '../lib/money';
import { checkExactSplit, splitEqually, withoutZeroShares } from '../lib/split';
import { addExpense, tryWrite, updateExpense, writeKeys } from '../firebase/actions';
import { useDraftId, useWritePending } from '../firebase/guard';
import type { GroupView } from '../store/useGroupView';
import { Sheet } from './ui/Sheet';
import { ExpenseIcon } from './ui/icons';
import { QUICK_EXPENSES } from './ui/iconKeys';
import { Avatar } from './ui/Avatar';
import { Money } from './ui/Money';
import { toast } from './ui/Toast';
import { btn, chip, cx, input, label } from './ui/styles';

/** Shared by the "Add expense" buttons (phone FAB, desktop panel) and the sheet they open. */
export const ADD_EXPENSE_MORPH = 'add-expense';

interface Props {
  open: boolean;
  onClose: () => void;
  view: GroupView;
  /** Expense to edit; omit to add a new one. */
  editing?: Expense | null;
  onManageMembers?: () => void;
}

/**
 * Add-expense flow, built for as few taps as possible:
 *   FAB → type amount (focused automatically) → Enter → description → Save.
 * Paid by defaults to you and the split defaults to everyone equally.
 * The same form edits an existing expense (whoever added it, or the host).
 */
export function ExpenseForm({ open, onClose, view, editing, onManageMembers }: Props) {
  // One draft per opening of the form: saving it twice (a double tap) adds one expense.
  const draftId = useDraftId(open);
  const pending = useWritePending(editing ? writeKeys.editEntry(editing) : writeKeys.newEntry(draftId));
  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={editing ? 'Edit expense' : 'Add expense'}
      // A new expense grows out of the "Add expense" button; editing slides up like other sheets.
      layoutId={editing ? undefined : ADD_EXPENSE_MORPH}
      footer={
        <button type="submit" form="expense-form" className={`${btn.primary} w-full`} disabled={pending}>
          {editing ? 'Save changes' : 'Save expense'}
        </button>
      }
    >
      <ExpenseFormBody
        view={view}
        editing={editing ?? null}
        draftId={draftId}
        onDone={onClose}
        onManageMembers={onManageMembers}
      />
    </Sheet>
  );
}

function ExpenseFormBody({
  view,
  editing,
  draftId,
  onDone,
  onManageMembers,
}: {
  view: GroupView;
  editing: Expense | null;
  draftId: string;
  onDone: () => void;
  onManageMembers?: () => void;
}) {
  // When editing, also list anyone in this expense who has since been removed,
  // so saving doesn't silently drop their share.
  const [members] = useState(() =>
    editing
      ? view.group.members.filter((m) => !m.removed || m.id === editing.paidBy || m.id in editing.shares)
      : view.activeMembers,
  );

  const [amountStr, setAmountStr] = useState(editing ? paiseToInput(editing.amount) : '');
  const [description, setDescription] = useState(editing?.description ?? '');
  const [paidBy, setPaidBy] = useState(editing?.paidBy ?? view.meId);
  const [mode, setMode] = useState<SplitMode>(editing?.splitMode ?? 'equal');
  const [selected, setSelected] = useState<Set<string>>(
    () => new Set(editing ? Object.keys(editing.shares) : members.map((m) => m.id)),
  );
  const [exactStrs, setExactStrs] = useState<Record<string, string>>(() =>
    editing?.splitMode === 'exact'
      ? Object.fromEntries(Object.entries(editing.shares).map(([id, p]) => [id, paiseToInput(p)]))
      : {},
  );
  const [submitted, setSubmitted] = useState(false);
  const amountRef = useRef<HTMLInputElement>(null);
  const descRef = useRef<HTMLInputElement>(null);

  const amount = parseRupees(amountStr);
  // Keep group order (host first) so leftover paise from equal splits land predictably.
  const selectedIds = members.filter((m) => selected.has(m.id)).map((m) => m.id);

  // Someone can leave (or be removed) while this form is open. A new expense shouldn't include
  // them; an old one may, but changing it changes what someone who has gone owes.
  const gone = [...new Set([paidBy, ...(mode === 'equal' ? selectedIds : members.map((m) => m.id).filter((id) => exactStrs[id]?.trim()))])]
    .filter((id) => view.goneLabel(id) !== null)
    .map(view.fullNameOf);

  // Recomputed every render: it's a handful of integer ops, cheaper than memo bookkeeping.
  const { shares, error, exact } = (() => {
    let error: string | null = null;
    if (!amountStr.trim()) error = 'Enter an amount.';
    else if (amount === null) error = 'That amount doesn’t look right. Use numbers, up to 2 decimals.';
    else if (amount === 0) error = 'Amount must be more than ₹0.';
    const total = amount ?? 0;
    if (!editing && gone.length) error ??= `${gone.join(', ')} ${gone.length === 1 ? 'is' : 'are'} no longer in this group. Take them out to save.`;

    if (mode === 'equal') {
      if (selectedIds.length === 0) error ??= 'Pick at least one person to split with.';
      const shares = total > 0 && selectedIds.length > 0 ? splitEqually(total, selectedIds) : null;
      return { shares, error, exact: null };
    }

    // Exact mode: blank inputs count as ₹0; invalid ones are reported by name.
    const parsed: Record<string, Paise> = {};
    const bad: string[] = [];
    for (const m of members) {
      const raw = exactStrs[m.id]?.trim();
      if (!raw) continue;
      const p = parseRupees(raw);
      if (p === null) bad.push(view.nameOf(m.id));
      else parsed[m.id] = p;
    }
    const exact = checkExactSplit(total, parsed);
    if (bad.length) error ??= `Check the amount for ${bad.join(', ')}.`;
    if (!exact.ok && total > 0) {
      error ??=
        exact.remaining > 0
          ? `${formatINR(exact.remaining)} still needs to be assigned.`
          : exact.remaining < 0
            ? `That's ${formatINR(-exact.remaining)} more than the total.`
            : 'Enter at least one amount.';
    }
    return { shares: withoutZeroShares(parsed), error, exact };
  })();

  const toggle = (id: string) =>
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  const allSelected = selected.size === members.length;

  const submit = (e: FormEvent) => {
    e.preventDefault();
    setSubmitted(true);
    if (error || !shares || amount === null) {
      if (amount === null || amount === 0) amountRef.current?.focus();
      return;
    }
    const desc = description.trim() || 'Untitled expense';
    const input = { description: desc, amount, paidBy, splitMode: mode, shares };
    const sent = tryWrite(() =>
      editing ? updateExpense(view.group, editing, input) : addExpense(view.group, input, draftId),
    );
    if (sent === null) return; // not sent (too fast): keep the form and what was typed
    if (sent) toast(editing ? `Saved "${desc}"` : `Added "${desc}" · ${formatINR(amount)}`);
    onDone();
  };

  // On the amount field, Enter moves on to the description instead of submitting early.
  const onAmountKey = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter' && !description.trim()) {
      e.preventDefault();
      descRef.current?.focus();
    }
  };

  return (
    <form id="expense-form" onSubmit={submit} className="space-y-6" noValidate>
      {members.length === 1 && onManageMembers && (
        <div className="flex items-center gap-3 rounded-md bg-surface-2 p-3 text-sm">
          <span className="flex-1 text-muted">It's just you in this group so far.</span>
          <button type="button" className={btn.small} onClick={onManageMembers}>
            Add friends
          </button>
        </div>
      )}

      {editing && gone.length > 0 && (
        <p className="rounded-md bg-surface-2 p-3 text-sm text-muted">
          {gone.join(', ')} {gone.length === 1 ? 'is' : 'are'} no longer in this group. Changing the amount or the split
          can leave them owing money, or being owed it.
        </p>
      )}

      {/* Amount: big, centred, focused on open */}
      <div className="text-center">
        <label htmlFor="amount" className="sr-only">
          Amount in rupees
        </label>
        <div className="flex items-baseline justify-center gap-1">
          <span className="text-xl font-medium text-muted">₹</span>
          {/*
            The input takes the exact width of its text: an invisible copy of the value sits in the
            same grid cell and sizes it. (A width in ch guessed wrong for "." and ",", which left a
            gap between ₹ and the number.) pr-0.5 leaves room for the caret. The input draws no
            outline, so the underline marks focus instead; it is always 2px so nothing moves.
          */}
          <span className="inline-grid max-w-[calc(100%-2rem)] min-w-0 border-b-2 border-transparent transition-colors focus-within:border-focus">
            <span
              aria-hidden
              className="invisible col-start-1 row-start-1 overflow-hidden pr-0.5 text-display font-semibold whitespace-pre tabular-nums"
            >
              {amountStr || '0'}
            </span>
            <input
              id="amount"
              ref={amountRef}
              value={amountStr}
              onChange={(e) => setAmountStr(e.target.value)}
              onKeyDown={onAmountKey}
              inputMode="decimal"
              enterKeyHint="next"
              placeholder="0"
              autoFocus={!editing}
              autoComplete="off"
              // size=1: no built-in ~20-character width, so only the copy above sets it
              size={1}
              className="col-start-1 row-start-1 w-full min-w-0 bg-transparent pr-0.5 text-display font-semibold tabular-nums outline-none placeholder:text-muted/40"
            />
          </span>
        </div>
        {submitted && error && (amount === null || amount === 0) && (
          <p className="mt-1 text-sm text-danger" role="alert">
            {error}
          </p>
        )}
      </div>

      <div>
        <label htmlFor="desc" className={label}>
          What was it for?
        </label>
        <input
          id="desc"
          ref={descRef}
          className={input}
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          placeholder="Dinner, cab, groceries…"
          enterKeyHint="done"
          maxLength={60}
          autoComplete="off"
        />
        {/* py-1 keeps the chips' focus rings clear of the scroll edge */}
        <div className="no-scrollbar -mx-5 mt-1 flex gap-2 overflow-x-auto px-5 py-1">
          {/* One-tap descriptions for the most common expenses (saves the plain word). */}
          {QUICK_EXPENSES.map((q) => (
            <button
              key={q.label}
              type="button"
              className={chip(description === q.label)}
              onClick={() => setDescription(q.label)}
            >
              <ExpenseIcon icon={q.icon} className="size-4" />
              {q.label}
            </button>
          ))}
        </div>
      </div>

      <fieldset>
        <legend className={label}>Paid by</legend>
        <div className="flex flex-wrap gap-2">
          {members.map((m) => (
            <button
              key={m.id}
              type="button"
              aria-pressed={paidBy === m.id}
              className={chip(paidBy === m.id)}
              onClick={() => setPaidBy(m.id)}
            >
              {view.nameOf(m.id)}
            </button>
          ))}
        </div>
      </fieldset>

      <fieldset>
        <div className="mb-2 flex items-center justify-between">
          <legend className={cx(label, 'mb-0')}>Split</legend>
          {/* Equal / exact toggle */}
          <div
            role="radiogroup"
            aria-label="Split mode"
            className="flex rounded-md bg-surface-2 p-0.5 text-xs font-semibold"
          >
            {(['equal', 'exact'] as const).map((m) => (
              <button
                key={m}
                type="button"
                role="radio"
                aria-checked={mode === m}
                onClick={() => setMode(m)}
                className={cx(
                  'rounded-sm px-3 py-1.5 transition active:scale-[.97]',
                  mode === m ? 'bg-accent text-accent-ink' : 'text-muted hover:text-ink',
                )}
              >
                {m === 'equal' ? 'Equally' : 'Exact amounts'}
              </button>
            ))}
          </div>
        </div>

        {mode === 'equal' ? (
          <>
            <div className="flex flex-wrap gap-2">
              {members.map((m) => {
                const on = selected.has(m.id);
                return (
                  <button
                    key={m.id}
                    type="button"
                    role="checkbox"
                    aria-checked={on}
                    className={chip(on)}
                    onClick={() => toggle(m.id)}
                  >
                    {on && <Check className="size-3.5" />}
                    {view.nameOf(m.id)}
                  </button>
                );
              })}
              {members.length > 2 && (
                <button
                  type="button"
                  className="h-9 rounded-sm px-2 text-sm font-medium text-muted transition hover:text-ink active:opacity-70"
                  onClick={() => setSelected(allSelected ? new Set() : new Set(members.map((m) => m.id)))}
                >
                  {allSelected ? 'Clear' : 'All'}
                </button>
              )}
            </div>
            <EqualPreview amount={amount} ids={selectedIds} shares={shares} nameOf={view.nameOf} />
          </>
        ) : (
          <>
            <ul className="space-y-2">
              {members.map((m) => (
                <li key={m.id} className="flex items-center gap-3">
                  <Avatar id={m.id} name={view.fullNameOf(m.id)} size="sm" />
                  <label htmlFor={`exact-${m.id}`} className="min-w-0 flex-1 truncate text-sm font-medium">
                    {view.nameOf(m.id)}
                  </label>
                  <div className="relative w-32">
                    <span className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-muted">₹</span>
                    <input
                      id={`exact-${m.id}`}
                      className={cx(input, 'h-10 pl-7 text-right tabular-nums')}
                      value={exactStrs[m.id] ?? ''}
                      onChange={(e) => setExactStrs((s) => ({ ...s, [m.id]: e.target.value }))}
                      inputMode="decimal"
                      placeholder="0"
                      autoComplete="off"
                    />
                  </div>
                </li>
              ))}
            </ul>
            {exact && amount !== null && amount > 0 && (
              // Sticky so the running total stays visible while typing in lower rows on a phone.
              <div className="sticky -bottom-5 -mx-5 mt-3 bg-surface px-5 pt-1 pb-3">
                <div
                  className={cx(
                    'flex items-center justify-between rounded-md px-4 py-2.5 text-sm',
                    exact.ok ? 'bg-accent/15 text-pos' : 'bg-surface-2',
                  )}
                >
                  <span className="text-muted tabular-nums">
                    <Money paise={exact.assigned} /> of <Money paise={amount} />
                  </span>
                  <span
                    className={cx(
                      'font-semibold',
                      exact.ok ? 'text-pos' : exact.remaining < 0 ? 'text-neg' : 'text-ink',
                    )}
                  >
                    {exact.ok ? (
                      <span className="inline-flex items-center gap-1">
                        <Check className="size-4" aria-hidden /> Adds up
                      </span>
                    ) : exact.remaining > 0 ? (
                      <>
                        <Money paise={exact.remaining} className="tabular-nums" /> left
                      </>
                    ) : (
                      <>
                        <Money paise={-exact.remaining} className="tabular-nums" /> over
                      </>
                    )}
                  </span>
                </div>
              </div>
            )}
          </>
        )}
      </fieldset>

      {/* Non-amount errors (amount errors are shown under the amount field) */}
      {submitted && error && amount !== null && amount > 0 && (
        <p className="text-sm text-danger" role="alert">
          {error}
        </p>
      )}
    </form>
  );
}

/**
 * "₹300 each" (or "₹33.34 / ₹33.33 each" when paise don't divide evenly), then each person's
 * share: the same split the form will save, rolling to the new value as the amount is typed.
 */
function EqualPreview({
  amount,
  ids,
  shares,
  nameOf,
}: {
  amount: Paise | null;
  ids: string[];
  shares: Record<string, Paise> | null;
  nameOf: (id: string) => string;
}) {
  const count = ids.length;
  if (!amount || count === 0) return null;
  const base = Math.floor(amount / count);
  const uneven = amount % count !== 0;
  return (
    <div className="mt-3">
      <p className="text-sm text-muted">
        <span className="font-semibold text-ink tabular-nums">
          {uneven ? (
            <>
              <Money paise={base + 1} /> / <Money paise={base} />
            </>
          ) : (
            <Money paise={base} />
          )}
        </span>{' '}
        each · {count} {count === 1 ? 'person' : 'people'}
      </p>
      {shares && count > 1 && (
        <ul className="mt-2 grid grid-cols-2 gap-x-5 gap-y-1 text-sm" aria-label="Each person's share">
          {ids.map((id) => (
            <li key={id} className="flex min-w-0 justify-between gap-2">
              <span className="truncate text-muted">{nameOf(id)}</span>
              <Money paise={shares[id] ?? 0} className="tabular-nums" />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
