import { ArrowRight } from 'lucide-react';
import type { Transfer } from '../types';
import { formatINR } from '../lib/money';
import { buildUpiLink, isValidVpa } from '../lib/upi';
import type { GroupView } from '../store/useGroupView';
import { Avatar } from './ui/Avatar';
import { Money } from './ui/Money';
import { btn, cx } from './ui/styles';

/** One suggested payment ("Rahul pays you ₹1,200") with a Settle button. */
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
  const me = view.meId;
  const fromName = view.fullNameOf(from);
  const toName = view.fullNameOf(to);
  // Grammar: "You pay Rahul" / "Rahul pays you" / "Rahul pays Priya".
  const [subject, verb, object] =
    from === me ? ['You', ' pay ', toName] : to === me ? [fromName, ' pays ', 'you'] : [fromName, ' pays ', toName];

  // v2 scaffold: when *I* owe someone who has a UPI ID saved, offer a deep link
  // that opens GPay/PhonePe with the amount pre-filled. Hidden until the
  // members screen gains a UPI ID field (see README roadmap).
  const payee = view.group.members.find((m) => m.id === to);
  const upiLink =
    from === me && payee?.upiId && isValidVpa(payee.upiId)
      ? buildUpiLink({ payeeVpa: payee.upiId, payeeName: payee.name, amount, note: `Hisaab: ${view.group.name}` })
      : null;

  return (
    // One row: avatars · who pays whom over the amount · buttons. In a narrow list (the desktop side
    // panel, under 20rem; @container is on the list) the names take the whole first line and the
    // amount and buttons share the second, so names aren't cut short.
    <li className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-3 rounded-md bg-surface-2/70 p-3 @max-xs:gap-y-1">
      <div className="col-start-1 row-span-2 row-start-1 flex items-center gap-1" aria-hidden>
        <Avatar id={from} name={fromName} size="sm" />
        <ArrowRight className="size-3.5 text-muted" />
        <Avatar id={to} name={toName} size="sm" />
      </div>
      <p className="col-start-2 row-start-1 truncate text-sm @max-xs:col-span-2">
        <span className="font-semibold">{subject}</span>
        <span className="text-muted">{verb}</span>
        <span className="font-semibold">{object}</span>
      </p>
      <p
        className={cx(
          'col-start-2 row-start-2 font-semibold tabular-nums',
          to === me ? 'text-pos' : from === me ? 'text-neg' : 'text-ink',
        )}
      >
        <Money paise={amount} />
      </p>
      <div className="col-start-3 row-span-2 row-start-1 flex items-center gap-2 @max-xs:row-span-1 @max-xs:row-start-2">
        {upiLink && (
          <a href={upiLink} className={btn.small}>
            Pay via UPI
          </a>
        )}
        <button
          type="button"
          className={btn.smallAccent}
          onClick={() => onSettle(transfer)}
          aria-label={`Settle: ${subject}${verb}${object} ${formatINR(amount)}`}
        >
          Settle
        </button>
      </div>
    </li>
  );
}
