/** Tiny className joiner: cx('a', cond && 'b') → 'a b'. */
export const cx = (...parts: (string | false | null | undefined)[]) => parts.filter(Boolean).join(' ');

const base =
  'inline-flex items-center justify-center gap-2 rounded-2xl font-semibold transition active:scale-[.98] disabled:opacity-40 disabled:pointer-events-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent';

export const btn = {
  primary: `${base} h-12 px-5 bg-accent text-accent-ink`,
  secondary: `${base} h-11 px-4 bg-surface-2 text-ink hover:brightness-110`,
  danger: `${base} h-12 px-5 bg-danger text-white`,
  small: `${base} h-9 px-3 text-sm rounded-xl bg-surface-2 text-ink hover:brightness-110`,
  // Separate variant rather than appending bg-accent to `small`: two bg-* classes
  // conflict and whichever Tailwind emits later wins, not the one written last.
  smallAccent: `${base} h-9 px-3 text-sm rounded-xl bg-accent text-accent-ink hover:brightness-105`,
  icon: 'inline-flex size-10 shrink-0 items-center justify-center rounded-full text-muted transition hover:bg-surface-2 hover:text-ink focus-visible:outline-2 focus-visible:outline-accent',
};

export const input =
  'w-full h-12 rounded-2xl bg-surface-2 border border-transparent px-4 text-base text-ink placeholder:text-muted/70 outline-none focus:border-accent transition';

/** Selectable pill used for "paid by", "split between" and group chips. */
export const chip = (selected: boolean) =>
  cx(
    'inline-flex shrink-0 items-center gap-1.5 h-9 px-3.5 rounded-full text-sm font-medium border transition select-none',
    selected ? 'bg-accent text-accent-ink border-accent' : 'bg-surface-2 text-ink border-line hover:border-muted/50',
  );

export const card = 'rounded-3xl bg-surface border border-line';

export const label = 'block text-xs font-semibold uppercase tracking-wider text-muted mb-2';
