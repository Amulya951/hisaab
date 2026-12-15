/**
 * The ledger's "settled" stamp, replacing the old party emoji. Decorative: the text next to
 * it ("All settled up") says the same thing, so screen readers skip it.
 * Thumps in (index.css .animate-stamp) when it appears: when a group reaches zero, or when you open a
 * settled group. Instant with reduced motion.
 */
export function Stamp({ children = 'Settled' }: { children?: string }) {
  return (
    <span
      aria-hidden
      className="animate-stamp inline-flex shrink-0 -rotate-6 items-center rounded-sm border-2 border-current px-2 py-0.5 font-display text-sm font-semibold tracking-[0.18em] text-gold-ink uppercase select-none"
    >
      {children}
    </span>
  );
}
