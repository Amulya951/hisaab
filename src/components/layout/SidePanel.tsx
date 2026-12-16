import { Plus } from 'lucide-react';
import { m } from 'motion/react';
import type { GroupView } from '../../store/useGroupView';
import { BalancesList } from '../BalancesList';
import { BalancesSkeleton } from '../Skeletons';
import { btn, cx } from '../ui/styles';
import { ADD_EXPENSE_MORPH } from '../ExpenseForm';

/**
 * Desktop right panel: "Add expense" (the phone's floating button) above the
 * same Settle up + Balances list the phone shows in its Balances tab, so who
 * owes whom is always on screen.
 */
export function SidePanel({
  view,
  onAddExpense,
  loading = false,
}: {
  view: GroupView;
  onAddExpense: () => void;
  /** Expenses still arriving: placeholders instead of "No expenses yet". */
  loading?: boolean;
}) {
  const empty = view.entries.length === 0;
  return (
    <aside
      aria-label="Settle up and balances"
      className="sticky top-0 h-dvh self-start overflow-y-auto border-l border-line"
    >
      {/* px-1 + the list's own px-4 = 20px gutters; the button and note match it */}
      <div className="space-y-6 px-1 pt-7 pb-10">
        <div className="px-4">
          {/* Grows into the Add expense dialog (layoutId); CSS transitions stay off the transform motion drives */}
          <m.button
            type="button"
            layoutId={ADD_EXPENSE_MORPH}
            onClick={onAddExpense}
            className={cx(btn.primary, 'w-full')}
            style={{ borderRadius: 10, transitionProperty: 'scale, opacity, background-color, color' }}
          >
            {/* layout: motion keeps the label its normal size while the button's box morphs */}
            <m.span layout className="inline-flex items-center gap-2">
              <Plus className="size-5" strokeWidth={2.5} /> Add expense
            </m.span>
          </m.button>
        </div>

        {loading ? (
          <BalancesSkeleton />
        ) : empty ? (
          // The phone's empty Balances tab repeats an "Add the first expense" button; here the
          // button sits directly above, so the panel only explains what will appear.
          <div className="mx-4 rounded-lg border border-dashed border-line-strong px-4 py-5 text-sm">
            <p className="font-display text-lg font-medium">No expenses yet</p>
            <p className="mt-1 text-muted">
              Add an expense and Hisaab works out who owes whom, with the fewest payments possible.
            </p>
          </div>
        ) : (
          <BalancesList view={view} onAddExpense={onAddExpense} />
        )}
      </div>
    </aside>
  );
}
