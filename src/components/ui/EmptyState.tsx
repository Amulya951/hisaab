import type { ReactNode } from 'react';
import type { LucideIcon } from 'lucide-react';

/** Friendly placeholder so no screen is ever blank. */
export function EmptyState({
  icon: Icon,
  title,
  children,
  action,
}: {
  icon: LucideIcon;
  title: string;
  children?: ReactNode;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center px-6 py-10 text-center">
      <div className="mb-4 flex size-16 items-center justify-center rounded-lg bg-surface-2 text-muted" aria-hidden>
        <Icon className="size-7" />
      </div>
      <h3 className="font-display text-lg font-medium">{title}</h3>
      {children && <p className="mt-1 max-w-xs text-sm text-muted">{children}</p>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}
