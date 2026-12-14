import type { ReactNode } from 'react';

/** Centred, logo-topped layout shared by the sign-in, verify and setup screens. */
export function AuthLayout({ children, subtitle }: { children: ReactNode; subtitle?: string }) {
  return (
    <main className="mx-auto flex min-h-dvh max-w-sm flex-col justify-center px-6 pt-[max(2rem,env(safe-area-inset-top))] pb-[max(2rem,env(safe-area-inset-bottom))]">
      <div className="mb-8 text-center">
        {/* The user's own icon (public/icons/icon-192.png) */}
        <img
          src="/icons/icon-192.png"
          alt=""
          width={72}
          height={72}
          className="mx-auto size-18 rounded-[22px] shadow-2xl shadow-brand/40"
        />
        <h1 className="mt-4 text-2xl font-bold tracking-tight">Hisaab</h1>
        <p className="mt-1 text-sm text-muted">{subtitle ?? 'Split without the paywall'}</p>
      </div>
      {children}
    </main>
  );
}

/** Shown for a moment while Firebase restores the session. */
export function Splash({ label = 'Loading…' }: { label?: string }) {
  return (
    <div className="flex min-h-dvh flex-col items-center justify-center gap-4" role="status">
      <img src="/icons/icon-192.png" alt="" width={64} height={64} className="size-16 animate-pulse rounded-[20px]" />
      <span className="text-sm text-muted">{label}</span>
    </div>
  );
}

/** A deployed build without its VITE_FIREBASE_* settings. Only the site owner can fix this. */
export function SetupNeeded() {
  return (
    <AuthLayout subtitle="Almost ready">
      <div className="rounded-3xl border border-line bg-surface p-5 text-sm">
        <p className="font-semibold">This copy of Hisaab isn't connected to Firebase yet.</p>
        <p className="mt-2 text-muted">
          If you run this site: add the <code className="text-ink">VITE_FIREBASE_*</code> environment variables in your
          Vercel project settings and redeploy. The README walks through it step by step (about 10 minutes, free).
        </p>
      </div>
    </AuthLayout>
  );
}
