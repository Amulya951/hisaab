import type { MouseEvent } from 'react';
import { Moon, Sun } from 'lucide-react';
import { usePrefs } from '../store/usePrefs';
import { switchTheme } from '../motion/theme';
import { btn, cx } from './ui/styles';

/**
 * Light/dark switch. `icon` is the round button in the phone header; `row` is
 * the labelled row in the desktop rail footer, where there is room for words.
 */
export function ThemeToggle({ variant = 'icon', className }: { variant?: 'icon' | 'row'; className?: string }) {
  const theme = usePrefs((s) => s.theme);
  const setTheme = usePrefs((s) => s.setTheme);
  const next = theme === 'dark' ? 'light' : 'dark';
  const Icon = theme === 'dark' ? Sun : Moon;
  const label = `Switch to ${next} mode`;
  // The new theme spreads out from this button (motion/theme.ts).
  const toggle = (e: MouseEvent<HTMLButtonElement>) => switchTheme(() => setTheme(next), e.currentTarget);

  if (variant === 'row') {
    return (
      <button
        type="button"
        onClick={toggle}
        aria-label={label}
        className={cx(
          'flex h-10 w-full items-center gap-3 rounded-md px-3 text-left text-sm font-medium text-muted transition hover:bg-surface-2 hover:text-ink active:scale-[.98]',
          className,
        )}
      >
        <Icon className="size-5" aria-hidden />
        {next === 'dark' ? 'Dark mode' : 'Light mode'}
      </button>
    );
  }

  return (
    <button type="button" className={cx(btn.icon, className)} onClick={toggle} aria-label={label} title={label}>
      <Icon className="size-5" />
    </button>
  );
}
