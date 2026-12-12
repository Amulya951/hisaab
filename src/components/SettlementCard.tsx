import { ArrowRight } from 'lucide-react';
import { ME_ID, type Transfer } from '../types';
import { formatINR } from '../lib/money';
import { buildUpiLink, isValidVpa } from '../lib/upi';
import type { GroupView } from '../store/useGroupView';
import { Avatar } from './ui/Avatar';
import { btn, cx } from './ui/styles';

/** One suggested payment ("Rahul pays Me ₹1,200") with a Settle button. */
export function SettlementCard({
  transfer,
  view,
  onSettle,
}: {
  transfer: Transfer;
  view: GroupView;
  onSettle: (t: Transfer) => void;
}) {
  const { from, to, amount } = transfer;
  const fromName = view.nameOf(from);
  const toName = view.nameOf(to);

  // v2 scaffold: when *I* owe someone who has a UPI ID saved, offer a deep link
  // that opens GPay/PhonePe with the amount pre-filled. Hidden until the
  // members screen gains a UPI ID field (see README roadmap).
  const payee = view.group.members.find((m) => m.id === to);
  const upiLink =
    from === ME_ID && payee?.upiId && isValidVpa(payee.upiId)
      ? buildUpiLink({ payeeVpa: payee.upiId, payeeName: payee.name, amount, note: `Hisaab: ${view.group.name}` })
      : null;

  return (
    <li className="flex items-center gap-3 rounded-2xl bg-surface-2/70 p-3">
      <div className="flex items-center gap-1" aria-hidden>
        <Avatar id={from} name={fromName} size="sm" />
        <ArrowRight className="size-3.5 text-muted" />
        <Avatar id={to} name={toName} size="sm" />
      </div>
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm">
          <span className="font-semibold">{fromName}</span>
          <span className="text-muted"> pays </span>
          <span className="font-semibold">{toName}</span>
        </p>
        <p
          className={cx(
            'font-bold tabular-nums',
            to === ME_ID ? 'text-pos' : from === ME_ID ? 'text-neg' : 'text-ink',
          )}
        >
          {formatINR(amount)}
        </p>
      </div>
      {upiLink && (
        <a href={upiLink} className={btn.small}>
          Pay via UPI
        </a>
      )}
      <button
        type="button"
        className={btn.smallAccent}
        onClick={() => onSettle(transfer)}
        aria-label={`Settle: ${fromName} pays ${toName} ${formatINR(amount)}`}
      >
        Settle
      </button>
    </li>
  );
}
