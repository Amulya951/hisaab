import type { ReactNode } from 'react';
import { usePrefs } from '../store/usePrefs';
import { LoadingShell } from './Skeletons';
import { HisaabMark } from './ui/HisaabMark';

/**
 * Layout shared by the invite sign-in, verify and setup screens.
 * Phones: logo, then the form, centred on the page. Tablets: the form sits on
 * a card. Wide screens: a split page that fills the window, with the name on
 * ruled paper on the left and the form on a full-height panel on the right.
 */
export function AuthLayout({ children, subtitle }: { children: ReactNode; subtitle?: string }) {
  return (
    <>
      {/* Painted above the page background and below the (positioned) content */}
      <div className="ledger-paper pointer-events-none fixed inset-0 hidden lg:block" aria-hidden />
      <main className="relative grid min-h-dvh content-center lg:grid-cols-[minmax(0,1fr)_clamp(28rem,38vw,46rem)] lg:content-stretch">
        <div className="flex flex-col items-center px-6 pt-[max(2rem,env(safe-area-inset-top))] pb-8 text-center lg:items-start lg:justify-center lg:px-gutter lg:py-16 lg:text-left">
          {/* The user's own icon (public/icons/icon-192.png) */}
          <img src="/icons/icon-192.png" alt="" width={72} height={72} className="app-icon size-18 lg:size-24" />
          <h1 className="mt-4 inline-flex items-baseline gap-2.5 font-display text-xl font-medium lg:mt-8 lg:gap-[0.3em] lg:text-hero">
            Hisaab
            <HisaabMark className="h-[0.8em] translate-y-[0.06em] text-gold-ink" />
          </h1>
          <p className="mt-1 text-sm text-muted lg:mt-4 lg:text-lead">{subtitle ?? 'Split without the paywall'}</p>
        </div>
        <div className="px-6 pb-[max(2rem,env(safe-area-inset-bottom))] lg:flex lg:flex-col lg:justify-center lg:border-l lg:border-line lg:bg-surface lg:px-[clamp(2.5rem,4vw,5rem)] lg:py-16">
          <div className="mx-auto w-full max-w-sm sm:max-w-[28rem] sm:rounded-lg sm:border sm:border-line sm:bg-surface sm:p-8 lg:max-w-[34rem] lg:rounded-none lg:border-0 lg:bg-transparent lg:p-0">
            {children}
          </div>
        </div>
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
