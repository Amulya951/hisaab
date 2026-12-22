import { useRef, useState, type ReactNode, type RefObject } from 'react';
import { m, useMotionValue, useTransform, type PanInfo } from 'motion/react';
import { ChevronDown, CloudUpload, HandCoins, History, Inbox, Pencil, Trash2 } from 'lucide-react';
import type { Entry, Expense, Paise, Settlement } from '../types';
import { formatINR } from '../lib/money';
import { isWaiting } from '../lib/payments';
import { peopleIn } from '../lib/leave';
import { removeEntry, tryWrite } from '../firebase/actions';
import { useCloud } from '../store/useCloud';
import type { GroupView } from '../store/useGroupView';
import { dayLabel, timeLabel } from '../utils/date';
import { useMediaQuery } from '../utils/useMediaQuery';
import { ConfirmPaymentButtons } from './PaymentsToConfirm';
import { ExpenseForm } from './ExpenseForm';
import { ConfirmDialog } from './ui/ConfirmDialog';
import { EmptyState } from './ui/EmptyState';
import { ExpenseIcon } from './ui/icons';
import { expenseIcon } from './ui/iconKeys';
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
  const paging = useCloud((s) => (s.history.groupId === view.group.id ? s.history : null));
  const loadMore = useCloud((s) => s.loadMoreEntries);
  const hasMore = paging?.hasMore ?? false;

  if (view.entries.length === 0 && !hasMore) {
    return (
      <EmptyState icon={Inbox} title="Nothing here yet">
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
    const sent = tryWrite(() => removeEntry(view.group, toRemove));
    if (sent === null) return; // too fast: the dialog stays open, to try again
    if (sent) toast(toRemove.kind === 'expense' ? `Deleted "${toRemove.description}"` : 'Payment deleted');
    setToRemove(null);
  };

  const removerNote =
    toRemove && toRemove.createdBy && toRemove.createdBy !== view.uid
      ? ` It was added by ${view.addedBy(toRemove)}.`
      : '';

  // Deleting money that involves someone who has gone gives them a balance again.
  const gone = toRemove ? peopleIn(toRemove).filter((id) => view.goneLabel(id)).map(view.fullNameOf) : [];
  const goneNote = gone.length
    ? ` ${gone.join(', ')} ${gone.length === 1 ? 'is' : 'are'} no longer in this group, so this can leave them owing money, or being owed it.`
    : '';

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

      {/* Only the newest entries are loaded; balances never depend on how many. */}
      {hasMore && (
        <div className="flex flex-col items-center gap-2 pt-1">
          <button
            type="button"
            className={btn.secondary}
            onClick={loadMore}
            disabled={paging?.loadingMore}
            aria-describedby="older-note"
          >
            <History className="size-4" aria-hidden />
            {paging?.loadingMore ? 'Loading older entries…' : 'Load older entries'}
          </button>
          <p id="older-note" className="text-xs text-muted">
            Showing the newest {view.entries.length} of {view.entryCount}
          </p>
        </div>
      )}
      {paging?.loadingMore && (
        <p className="sr-only" role="status">
          Loading older entries…
        </p>
      )}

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
              {goneNote}
            </>
          )
        }
        onConfirm={confirmRemove}
        onCancel={() => setToRemove(null)}
      />
    </div>
  );
}

/** Small "not uploaded yet" marker for entries saved offline. */
function Unsynced({ view, id }: { view: GroupView; id: string }) {
  if (!view.pendingIds.has(id)) return null;
  return (
    <span
      className="ml-1 inline-flex items-center gap-0.5 align-middle text-xs text-muted"
      title="Saved on this device, not synced yet"
    >
      <CloudUpload className="size-3" aria-hidden />
      <span className="sr-only">not synced yet</span>
    </span>
  );
}

/**
 * Row anatomy, shared by expenses and payments so amounts line up down the list:
 *   [icon] [title / meta ......] [amount column] [chevron slot] [trash slot]
 * The amount is the row's most prominent text, right-aligned in a column of
 * fixed-width digits; empty slots are kept so the column never moves.
 *
 * Deleting: the row has a trash icon, except on touch screens (it crowds the
 * title on a phone); there you open the row and tap the labelled Delete, which
 * every opened row you may delete also has, or swipe the row left. All three open the same confirmation.
 */
const ROW = 'flex items-center gap-3 py-3 pr-1 pl-4 transition-colors hover:bg-surface-2/40 pointer-coarse:pr-4';
const ROW_BUTTON =
  'flex min-w-0 flex-1 items-center gap-3 rounded-md text-left transition-opacity focus-visible:-outline-offset-2 active:opacity-70';

function AmountCell({
  note,
  amount,
  tone,
}: {
  note: string | null;
  amount: Paise | null;
  tone: 'pos' | 'neg' | 'ink';
}) {
  return (
    <span className="min-w-20 shrink-0 text-right">
      {note && <span className="block text-xs text-muted">{note}</span>}
      {amount !== null && (
        <span
          className={cx(
            'block text-lg leading-6 font-semibold tabular-nums',
            tone === 'pos' ? 'text-pos' : tone === 'neg' ? 'text-neg' : 'text-ink',
          )}
        >
          {formatINR(amount)}
        </span>
      )}
    </span>
  );
}

function Chevron({ open }: { open: boolean }) {
  return <ChevronDown className={cx('size-4 shrink-0 text-muted transition', open && 'rotate-180')} aria-hidden />;
}

/** The row's trash icon (not on touch screens), or an empty slot of the same size. */
function TrashSlot({ label, onDelete }: { label: string; onDelete?: () => void }) {
  if (!onDelete) return <span className="size-10 shrink-0 pointer-coarse:hidden" aria-hidden />;
  return (
    <button
      type="button"
      className={cx(btn.icon, 'focus-visible:-outline-offset-2 pointer-coarse:hidden')}
      onClick={onDelete}
      aria-label={label}
    >
      <Trash2 className="size-4" />
    </button>
  );
}

/** Labelled Delete inside an opened row, so removing never depends on an icon or a gesture. */
function DeleteButton({ label, onDelete }: { label: string; onDelete: () => void }) {
  return (
    <button type="button" className={btn.smallDanger} onClick={onDelete} aria-label={label}>
      <Trash2 className="size-3.5" /> Delete
    </button>
  );
}

// Opened-row panel, indented under the title (16px gutter + 40px icon + 12px gap)
const PANEL = 'animate-fade bg-surface-2/50 pt-1 pr-4 pb-3 pl-[4.25rem] text-sm';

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
  const swiped = useRef(false);
  const canSwipe = useMediaQuery(COARSE) && view.canEdit(e);
  // Icon from the description; a leading emoji from the old quick chips is shown as its icon instead.
  const { key: icon, label } = expenseIcon(e.description);
  const people = Object.keys(e.shares).length;
  const canEdit = view.canEdit(e);
  const addedBy = view.addedBy(e);
  const deleteLabel = `Delete ${e.description}`;

  // My stake: what I paid minus my share.
  const paidByMe = e.paidBy === view.meId;
  const myShare = e.shares[view.meId] ?? 0;
  const net = (paidByMe ? e.amount : 0) - myShare;
  const involved = paidByMe || myShare > 0;

  return (
    <li>
      <SwipeToDelete enabled={canSwipe} onDelete={onDelete} swiped={swiped}>
        <div className={ROW}>
          <button
            type="button"
            className={ROW_BUTTON}
            onClick={() => !wasSwipe(swiped) && setOpen((o) => !o)}
            aria-expanded={open}
          >
            <span
              className="flex size-10 shrink-0 items-center justify-center rounded-md bg-surface-2 text-muted"
              aria-hidden
            >
              <ExpenseIcon icon={icon} />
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
            {net !== 0 ? (
              <AmountCell
                note={net > 0 ? 'you lent' : 'you borrowed'}
                amount={Math.abs(net)}
                tone={net > 0 ? 'pos' : 'neg'}
              />
            ) : (
              <AmountCell note={involved ? 'just you' : 'not involved'} amount={null} tone="ink" />
            )}
            <Chevron open={open} />
          </button>
          <TrashSlot label={deleteLabel} onDelete={canEdit ? onDelete : undefined} />
        </div>
      </SwipeToDelete>

      {open && (
        <div className={PANEL}>
          <ul className="space-y-1">
            {Object.entries(e.shares).map(([id, share]) => (
              <li key={id} className="flex justify-between gap-3">
                <span className="truncate text-muted">{view.nameOf(id)}</span>
                <span className="tabular-nums">{formatINR(share)}</span>
              </li>
            ))}
          </ul>
          <p className="mt-3 text-xs text-muted">
            {addedBy ? `Added by ${addedBy}` : 'Added'} at {timeLabel(e.createdAt)}
            {e.updatedAt && e.updatedAt - e.createdAt > 60_000 ? ' · edited' : ''}
          </p>
          {canEdit && (
            <div className="mt-3 flex gap-2">
              <button type="button" className={btn.small} onClick={onEdit}>
                <Pencil className="size-3.5" /> Edit
              </button>
              <DeleteButton label={deleteLabel} onDelete={onDelete} />
            </div>
          )}
        </div>
      )}
    </li>
  );
}

function SettlementItem({
  settlement: s,
  view,
  onDelete,
}: {
  settlement: Settlement;
  view: GroupView;
  onDelete: () => void;
}) {
  const [open, setOpen] = useState(false);
  const swiped = useRef(false);
  const canSwipe = useMediaQuery(COARSE) && view.canEdit(s);
  const me = view.meId;
  const mine = s.to === me ? 'you received' : s.from === me ? 'you paid' : null;
  const addedBy = view.addedBy(s);
  const canEdit = view.canEdit(s);
  const waiting = isWaiting(s);
  const confirmable = waiting && view.canConfirm(s);
  const opens = canEdit || confirmable;

  const body = (
    <>
      <span className="flex size-10 shrink-0 items-center justify-center rounded-md bg-accent/15 text-pos" aria-hidden>
        <HandCoins className="size-5" />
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
        {waiting && (
          <span className="block text-xs font-medium text-gold-ink">
            Waiting for {s.to === me ? 'you' : view.fullNameOf(s.to)} to confirm
          </span>
        )}
      </span>
      <AmountCell note={mine} amount={s.amount} tone="ink" />
    </>
  );

  return (
    <li>
      <SwipeToDelete enabled={canSwipe} onDelete={onDelete} swiped={swiped}>
        <div className={ROW}>
          {opens ? (
            // Opens to show a labelled Delete (the only way to delete on touch screens), and Yes/No while it waits
            <button
              type="button"
              className={ROW_BUTTON}
              onClick={() => !wasSwipe(swiped) && setOpen((o) => !o)}
              aria-expanded={open}
            >
              {body}
              <Chevron open={open} />
            </button>
          ) : (
            <div className="flex min-w-0 flex-1 items-center gap-3">
              {body}
              {/* Where an expense row has its chevron */}
              <span className="size-4 shrink-0" aria-hidden />
            </div>
          )}
          <TrashSlot label="Delete payment" onDelete={canEdit ? onDelete : undefined} />
        </div>
      </SwipeToDelete>

      {open && opens && (
        <div className={cx(PANEL, 'flex flex-wrap gap-2')}>
          {confirmable && <ConfirmPaymentButtons payment={s} view={view} />}
          {canEdit && <DeleteButton label="Delete payment" onDelete={onDelete} />}
        </div>
      )}
    </li>
  );
}

const COARSE = '(pointer: coarse)';
/** Finger travel (px) past which letting go asks to delete. A quick flick counts too, if it went far enough to be deliberate. */
const SWIPE_DISTANCE = 110;
const FLICK_DISTANCE = 64;
const FLICK_VELOCITY = -600;

/** True (once) if the tap that's ending was really the end of a swipe, so it doesn't also open the row. */
function wasSwipe(swiped: RefObject<boolean>) {
  const was = swiped.current;
  swiped.current = false;
  return was;
}

/**
 * Swipe a row left to delete it: touch screens, rows you're allowed to delete.
 * The row follows the finger with some resistance and a red "Delete" shows
 * underneath; let go past the threshold (or flick) and it opens the same
 * confirmation as the Delete button, then springs back either way. Vertical
 * scrolling is untouched (touch-action: pan-y). With reduced motion on, the
 * row still follows the finger but returns instantly.
 */
function SwipeToDelete({
  enabled,
  onDelete,
  swiped,
  children,
}: {
  enabled: boolean;
  onDelete: () => void;
  swiped: RefObject<boolean>;
  children: ReactNode;
}) {
  const x = useMotionValue(0);
  const reveal = useTransform(x, [-72, -16], [1, 0]);
  if (!enabled) return children;

  const onDragEnd = (_: PointerEvent, info: PanInfo) => {
    const far = info.offset.x < -SWIPE_DISTANCE;
    const flick = info.offset.x < -FLICK_DISTANCE && info.velocity.x < FLICK_VELOCITY;
    if (far || flick) onDelete();
  };

  return (
    <div
      className="relative"
      // A new touch starts fresh, so a swipe whose click never came can't swallow the next tap
      onPointerDownCapture={() => (swiped.current = false)}
    >
      <m.div
        aria-hidden
        style={{ opacity: reveal }}
        className="absolute inset-0 flex items-center justify-end gap-2 bg-danger pr-5 text-sm font-semibold text-danger-ink"
      >
        <Trash2 className="size-4" /> Delete
      </m.div>
      <m.div
        drag="x"
        dragDirectionLock
        dragConstraints={{ left: 0, right: 0 }}
        dragElastic={{ left: 0.65, right: 0 }}
        dragSnapToOrigin
        dragTransition={{ bounceStiffness: 600, bounceDamping: 38 }}
        onDragStart={() => (swiped.current = true)}
        onDragEnd={onDragEnd}
        style={{ x, touchAction: 'pan-y' }}
        className="relative bg-surface"
      >
        {children}
      </m.div>
    </div>
  );
}
