/**
 * v2 (scaffolded): expense categories. `Expense.category` already exists in
 * the data model, so adding a picker to ExpenseForm needs no data migration.
 */
export const CATEGORIES = [
  { id: 'food', emoji: '🍔', label: 'Food' },
  { id: 'groceries', emoji: '🛒', label: 'Groceries' },
  { id: 'rent', emoji: '🏠', label: 'Rent' },
  { id: 'utilities', emoji: '💡', label: 'Utilities' },
  { id: 'travel', emoji: '✈️', label: 'Travel' },
  { id: 'transport', emoji: '🚕', label: 'Transport' },
  { id: 'shopping', emoji: '🛍️', label: 'Shopping' },
  { id: 'fun', emoji: '🎬', label: 'Entertainment' },
  { id: 'other', emoji: '🧾', label: 'Other' },
] as const;

export type CategoryId = (typeof CATEGORIES)[number]['id'];

export function categoryEmoji(id: string | undefined): string {
  return CATEGORIES.find((c) => c.id === id)?.emoji ?? '🧾';
}
