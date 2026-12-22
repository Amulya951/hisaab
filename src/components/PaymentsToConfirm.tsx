import { useState } from 'react';
import { Check, HandCoins } from 'lucide-react';
import type { Settlement } from '../types';
import { confirmPayment, removeEntry, tryWrite } from '../firebase/actions';
import { formatINR } from '../lib/money';
import type { GroupView } from '../store/useGroupView';
import { ConfirmDialog } from './ui/ConfirmDialog';
import { toast } from './ui/Toast';
import { btn, card, cx } from './ui/styles';

/** Payments waiting for my answer, at the top of the group so they aren't missed. */
export function PaymentsToConfirm({ view }: { view: GroupView }) {
  if (view.toConfirm.length === 0) return null;
  return (
    <section aria-label="Payments to confirm" className="mx-4 mt-3">
      <ul className="space-y-2">
        {view.toConfirm.map((p) => (
          <li key={p.id} className={cx(card, 'flex flex-wrap items-center gap-3 p-4')}>
            <HandCoins className="size-5 shrink-0 text-gold-ink" aria-hidden />
            <p className="min-w-[12rem] flex-1 text-sm">
              <strong>{view.nameOf(p.from)}</strong> paid {p.to === view.meId ? 'you' : view.nameOf(p.to)}{' '}
              <strong>{formatINR(p.amount)}</strong>.{' '}
              {p.to === view.meId ? 'Did you get it?' : `${view.fullNameOf(p.to)} can’t confirm it here. Did it arrive?`}
            </p>
            <ConfirmPaymentButtons payment={p} view={view} />
          </li>
        ))}
      </ul>
    </section>
  );
}

/** "Yes, I got it" / "No": also in the opened history row. */
export function ConfirmPaymentButtons({ payment: p, view }: { payment: Settlement; view: GroupView }) {
  const [refusing, setRefusing] = useState(false);
  const mine = p.to === view.meId;
  const payer = view.fullNameOf(p.from);

  const yes = () => {
    if (tryWrite(() => confirmPayment(view.group, p))) toast(`Confirmed: ${formatINR(p.amount)} from ${view.nameOf(p.from)}`);
  };
  const no = () => {
    const sent = tryWrite(() => removeEntry(view.group, p));
    if (sent === null) return; // too fast: the dialog stays open
    if (sent) toast('Payment removed');
    setRefusing(false);
  };

  return (
    <div className="flex flex-wrap gap-2">
      <button type="button" className={btn.smallAccent} onClick={yes}>
        <Check className="size-4" aria-hidden /> {mine ? 'Yes, I got it' : 'Yes, it arrived'}
      </button>
      <button type="button" className={btn.small} onClick={() => setRefusing(true)}>
        {mine ? 'No, I didn’t' : 'No, it didn’t'}
      </button>
      <ConfirmDialog
        open={refusing}
        title={mine ? 'Didn’t get this payment?' : 'Payment didn’t arrive?'}
        message={
          <>
            The payment of <strong className="text-ink">{formatINR(p.amount)}</strong> from {payer} will be removed, so the
            money is owed again. Everyone in the group will see the change.
          </>
        }
        confirmLabel="Remove payment"
        onConfirm={no}
        onCancel={() => setRefusing(false)}
      />
    </div>
  );
}
