import {
  CarTaxiFront,
  Clapperboard,
  Coffee,
  Fuel,
  House,
  Luggage,
  PartyPopper,
  ReceiptText,
  ShoppingBasket,
  Utensils,
  type LucideIcon,
} from 'lucide-react';
import type { IconKey } from './iconKeys';
import { cx } from './styles';

/**
 * The expense icon set: one lucide family, one stroke weight (set for every
 * lucide icon in index.css), drawn at one optical size per context.
 */
export const EXPENSE_ICONS: Record<IconKey, LucideIcon> = {
  food: Utensils,
  chai: Coffee,
  cab: CarTaxiFront,
  fuel: Fuel,
  groceries: ShoppingBasket,
  movie: Clapperboard,
  home: House,
  trip: Luggage,
  party: PartyPopper,
  receipt: ReceiptText,
};

export function ExpenseIcon({ icon, className }: { icon: IconKey; className?: string }) {
  const Icon = EXPENSE_ICONS[icon];
  return <Icon className={cx('size-5 shrink-0', className)} aria-hidden />;
}
