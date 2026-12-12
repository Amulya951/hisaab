import { Moon, Sun } from 'lucide-react';
import { useHisaab } from '../store/useHisaab';
import { btn } from './ui/styles';

export function Header() {
  const theme = useHisaab((s) => s.theme);
  const setTheme = useHisaab((s) => s.setTheme);
  const next = theme === 'dark' ? 'light' : 'dark';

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
      </div>
    </header>
  );
}
