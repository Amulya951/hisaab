import { cx } from './styles';

/**
 * A placeholder in the shape of something still loading. Decorative: each
 * loading screen announces itself once with a status message instead. Pulses
 * only when the device allows motion.
 */
export function Skeleton({
  className,
  onTint,
}: {
  className?: string;
  /** On a surface-2 panel: use a darker bar. */ onTint?: boolean;
}) {
  return (
    <span
      aria-hidden
      className={cx('block rounded-sm motion-safe:animate-pulse', onTint ? 'bg-line' : 'bg-surface-2', className)}
    />
  );
}
