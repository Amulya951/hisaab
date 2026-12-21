import { useCloud } from '../store/useCloud';
import { Avatar } from './ui/Avatar';
import { ThemeToggle } from './ThemeToggle';
import { COLUMN_EDGE } from './layout/widths';
import { cx } from './ui/styles';

/** Phone and tablet header. On desktop the left rail carries the same mark, theme switch and account. */
export function Header({ onProfile }: { onProfile: () => void }) {
  const user = useCloud((s) => s.user);
  const profile = useCloud((s) => (s.user ? s.profiles[s.user.uid] : undefined));
  const myName = profile?.name ?? user?.displayName ?? user?.email ?? '';

  return (
    <header className="sticky top-0 z-30 border-b border-line bg-bg/85 pt-[env(safe-area-inset-top)] backdrop-blur-md">
      <div className={cx('flex h-14 items-center gap-3', COLUMN_EDGE)}>
        {/* The user's own icon (public/icons/icon-192.png, generated from public/icon.png) */}
        <img src="/icons/icon-192.png" alt="" width={32} height={32} className="app-icon size-8" />
        <div className="leading-tight">
          <h1 className="font-display text-lg font-medium">Hisaab</h1>
          <p className="text-xs text-muted">Split without the paywall</p>
        </div>
        <ThemeToggle className="ml-auto" />
        {user ? (
          <button
            type="button"
            onClick={onProfile}
            className="-mr-1 rounded-full p-1 transition hover:bg-surface-2 active:scale-[.94]"
            aria-label="Your account"
            title="Your account"
          >
            <Avatar id={user.uid} name={myName} size="sm" photo={profile?.photo ?? null} me />
          </button>
        ) : (
          // Keeps the theme button where it will be once the account button appears
          <span className="-mr-1 size-9 shrink-0" aria-hidden />
        )}
      </div>
    </header>
  );
}
