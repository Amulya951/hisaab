/** Tiny className joiner: cx('a', cond && 'b') → 'a b'. */
export const cx = (...parts: (string | false | null | undefined)[]) => parts.filter(Boolean).join(' ');

/*
 * Shared recipes. Radius by element type (index.css): chips/badges rounded-sm,
 * buttons/inputs/tiles rounded-md, cards/sheets rounded-lg. The focus ring is
 * global (:focus-visible in index.css), so recipes don't repeat it.
 */
const base =
  'inline-flex items-center justify-center gap-2 rounded-md font-medium transition active:scale-[.97] disabled:opacity-40 disabled:pointer-events-none';

export const btn = {
  primary: `${base} h-12 px-5 bg-accent text-accent-ink font-semibold hover:opacity-90`,
  secondary: `${base} h-11 px-4 bg-surface-2 text-ink hover:bg-line`,
  danger: `${base} h-12 px-5 bg-danger text-danger-ink font-semibold hover:opacity-90`,
  small: `${base} h-9 px-3 text-sm bg-surface-2 text-ink hover:bg-line`,
  // Separate variant rather than appending bg-accent to `small`: two bg-* classes
  // conflict and whichever Tailwind emits later wins, not the one written last.
  smallAccent: `${base} h-9 px-3 text-sm bg-accent text-accent-ink hover:opacity-90`,
  smallDanger: `${base} h-9 px-3 text-sm bg-surface-2 text-danger hover:bg-line`,
  icon: 'inline-flex size-10 shrink-0 items-center justify-center rounded-full text-muted transition hover:bg-surface-2 hover:text-ink active:scale-[.94]',
};

/** Text inputs: a ≥3:1 outline identifies the field (WCAG 1.4.11). */
export const input =
  'w-full h-12 rounded-md bg-surface border border-line-strong px-4 text-base text-ink placeholder:text-muted outline-none focus:border-accent focus:ring-1 focus:ring-accent transition';

/** Selectable chip used for "paid by", "split between" and suggestions. */
export const chip = (selected: boolean) =>
  cx(
    'inline-flex shrink-0 items-center gap-1.5 h-9 px-3 rounded-sm text-sm font-medium border transition select-none active:scale-[.97]',
    selected ? 'bg-accent text-accent-ink border-accent' : 'bg-surface-2 text-ink border-line hover:border-line-strong',
  );

export const card = 'rounded-lg bg-surface border border-line';

export const label = 'block text-xs font-semibold uppercase tracking-wider text-muted mb-2';
