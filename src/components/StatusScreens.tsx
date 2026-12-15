import type { ReactNode } from 'react';
import { usePrefs } from '../store/usePrefs';
import { LoadingShell } from './Skeletons';
import { HisaabMark } from './ui/HisaabMark';

/**
 * Centred, logo-topped layout shared by the sign-in, verify and setup screens.
 * Phones: the form sits on the page. Wider screens: it sits on a card, and on
 * desktops faint ruled paper fills the space around it.
 */
export function AuthLayout({ children, subtitle }: { children: ReactNode; subtitle?: string }) {
  return (
    <>
      {/* Painted above the page background and below the (positioned) form */}
      <div className="ledger-paper pointer-events-none fixed inset-0 hidden lg:block" aria-hidden />
      <main className="relative mx-auto flex min-h-dvh max-w-sm flex-col justify-center px-6 pt-[max(2rem,env(safe-area-inset-top))] pb-[max(2rem,env(safe-area-inset-bottom))] sm:max-w-[28rem]">
        <div className="mb-8 text-center">
          {/* The user's own icon (public/icons/icon-192.png) */}
          <img src="/icons/icon-192.png" alt="" width={72} height={72} className="app-icon mx-auto size-18" />
          <h1 className="mt-4 inline-flex items-baseline gap-2.5 font-display text-xl font-medium">
            Hisaab
            <HisaabMark className="h-[0.8em] translate-y-[0.06em] text-gold-ink" />
          </h1>
          <p className="mt-1 text-sm text-muted">{subtitle ?? 'Split without the paywall'}</p>
        </div>
        <div className="sm:rounded-lg sm:border sm:border-line sm:bg-surface sm:p-8">{children}</div>
      </main>
    </>
  );
}

/**
 * Shown for a moment while Firebase restores the session. Someone who had a
 * group open last time is almost certainly signed in, so they see the shape of
 * the main screen straight away; anyone else sees the plain logo.
 */
export function Splash({ label = 'Loading…' }: { label?: string }) {
  const returning = usePrefs((s) => s.activeGroupId !== null);
  if (returning) return <LoadingShell label={label} />;
  return (
    <div className="flex min-h-dvh flex-col items-center justify-center" role="status">
      <img src="/icons/icon-192.png" alt="" width={64} height={64} className="app-icon size-16" />
      <span className="sr-only">{label}</span>
    </div>
  );
}

/** A deployed build without its VITE_FIREBASE_* settings. Only the site owner can fix this. */
export function SetupNeeded() {
  return (
    <AuthLayout subtitle="Almost ready">
      <div className="rounded-lg border border-line bg-surface p-5 text-sm sm:rounded-none sm:border-0 sm:bg-transparent sm:p-0">
        <p className="font-semibold">This copy of Hisaab isn't connected to Firebase yet.</p>
        <p className="mt-2 text-muted">
          If you run this site: add the <code className="text-ink">VITE_FIREBASE_*</code> environment variables in your
          Vercel project settings and redeploy. The README walks through it step by step (about 10 minutes, free).
        </p>
      </div>
    </AuthLayout>
  );
}
