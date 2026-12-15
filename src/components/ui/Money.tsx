import NumberFlow from '@number-flow/react';
import type { Paise } from '../../types';
import { formatINR } from '../../lib/money';
import { inrFlow } from '../../lib/moneyFlow';
import { ROLL } from '../../motion/tokens';

/**
 * An amount whose digits roll to the new value when it changes (group switch,
 * a new expense, a settle-up). Draws the same text as formatINR. Screen
 * readers, find-in-page and copy read the plain text twin; the animated
 * digits are hidden from them. NumberFlow already goes instant under
 * prefers-reduced-motion.
 */
export function Money({ paise, sign, className }: { paise: Paise; sign?: boolean; className?: string }) {
  return (
    <span className={className}>
      <span className="sr-only">{formatINR(paise, { sign })}</span>
      <NumberFlow aria-hidden {...inrFlow(paise, { sign })} {...ROLL} />
    </span>
  );
}
