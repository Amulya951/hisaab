import { Moon, Sun } from 'lucide-react';
import { useCloud } from '../store/useCloud';
import { usePrefs } from '../store/usePrefs';
import { Avatar } from './ui/Avatar';
import { btn } from './ui/styles';

export function Header({ onProfile }: { onProfile: () => void }) {
  const theme = usePrefs((s) => s.theme);
  const setTheme = usePrefs((s) => s.setTheme);
  const user = useCloud((s) => s.user);
  const profile = useCloud((s) => (s.user ? s.profiles[s.user.uid] : undefined));
  const next = theme === 'dark' ? 'light' : 'dark';
  const myName = profile?.name ?? user?.displayName ?? user?.email ?? '';

  return (
    <header className="sticky top-0 z-30 border-b border-line bg-bg/85 pt-[env(safe-area-inset-top)] backdrop-blur-md">
      <div className="mx-auto flex h-14 max-w-xl items-center gap-3 px-4">
        {/* The user's own icon (public/icons/icon-192.png, generated from public/icon.png) */}
        <img src="/icons/icon-192.png" alt="" width={32} height={32} className="size-8 rounded-[9px] shadow-sm" />
        <div className="leading-tight">
          <h1 className="text-lg font-bold tracking-tight">Hisaab</h1>
          <p className="text-[11px] text-muted">Split without the paywall</p>
        </div>
        <button
          type="button"
          className={`${btn.icon} ml-auto`}
          onClick={() => setTheme(next)}
          aria-label={`Switch to ${next} mode`}
          title={`Switch to ${next} mode`}
        >
          {theme === 'dark' ? <Sun className="size-5" /> : <Moon className="size-5" />}
        </button>
        {user && (
          <button
            type="button"
            onClick={onProfile}
            className="-mr-1 rounded-full p-1 transition hover:bg-surface-2 focus-visible:outline-2 focus-visible:outline-accent"
            aria-label="Your account"
            title="Your account"
          >
            <Avatar id={user.uid} name={myName} size="sm" photo={profile?.photo ?? null} me />
          </button>
        )}
      </div>
    </header>
  );
}
