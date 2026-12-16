import { useState } from 'react';
import { CircleCheck, HandCoins, RefreshCw, ShieldCheck, WifiOff, type LucideIcon } from 'lucide-react';
import { AuthCard } from './AuthCard';
import { PrivacyTermsSheet } from './PrivacyTerms';
import { ThemeToggle } from './ThemeToggle';
import { HisaabMark } from './ui/HisaabMark';
import { btn, cx } from './ui/styles';

/**
 * The page a signed-out visitor lands on: what Hisaab is, beside the sign-in
 * card. One column on phones (pitch, then the card), two on wider screens.
 * Written for people and search engines alike: one h1, a section per idea.
 */
export function LandingSection() {
  const [legalOpen, setLegalOpen] = useState(false);

  return (
    <div className="relative flex min-h-dvh flex-col">
      {/* Faint ruled paper behind everything on wide screens, as on the sign-in screen */}
      <div className="ledger-paper pointer-events-none fixed inset-0 hidden lg:block" aria-hidden />

      <header className="relative mx-auto flex w-full max-w-6xl items-center justify-between gap-2 px-5 pt-[max(1rem,env(safe-area-inset-top))] sm:px-8">
        <a href="/" className="flex items-center gap-3 rounded-md">
          <img src="/icons/icon-192.png" alt="" width={40} height={40} className="app-icon size-10" />
          <span className="inline-flex items-baseline gap-2 font-display text-lg font-medium sm:text-xl">
            Hisaab
            {/* The Devanagari mark only where there's room beside "Sign in" */}
            <span className="hidden min-[360px]:inline">
              <HisaabMark className="h-[0.8em] translate-y-[0.06em] text-gold-ink" />
            </span>
          </span>
        </a>
        <div className="flex items-center gap-1">
          <ThemeToggle />
          <a href="#get-started" className={cx(btn.small, 'whitespace-nowrap')}>
            Sign in
          </a>
        </div>
      </header>

      <main className="relative mx-auto w-full max-w-6xl flex-1 px-5 sm:px-8">
        <section
          aria-labelledby="landing-title"
          className="grid gap-10 pt-10 pb-12 lg:grid-cols-[minmax(0,1fr)_26rem] lg:items-center lg:gap-16 lg:pt-16 lg:pb-20"
        >
          <div>
            <p className="text-xs font-semibold tracking-wider text-gold-ink uppercase">Free group expense splitter</p>
            <h1
              id="landing-title"
              className="mt-3 font-display text-xl font-medium text-balance sm:text-display"
            >
              Split bills with friends, <span className="text-pos">without the paywall</span>
            </h1>
            <p className="mt-5 max-w-xl text-base text-muted text-pretty sm:text-lg">
              Hisaab is a shared khata for trips, flatmates and dinners. Note who paid what, see who owes whom, and
              settle up in as few payments as possible. Free, with no daily limits.
            </p>
            <ul className="mt-6 space-y-2" aria-label="Free and unlimited">
              {[
                'Unlimited groups and expenses',
                'No daily limits, paywall or premium tier',
                'Works on any phone or laptop, no app store needed',
              ].map((t) => (
                <li key={t} className="flex items-start gap-2.5">
                  <CircleCheck className="mt-0.5 size-5 shrink-0 text-pos" aria-hidden />
                  <span>{t}</span>
                </li>
              ))}
            </ul>
          </div>

          <section
            id="get-started"
            aria-label="Sign in or create an account"
            className="scroll-mt-6 rounded-lg border border-line bg-surface p-5 sm:p-8"
          >
            <AuthCard />
          </section>
        </section>

        <section aria-labelledby="pillars-title" className="border-t border-line py-12 lg:py-16">
          <h2 id="pillars-title" className="font-display text-lg font-medium sm:text-xl">
            Everything a shared khata needs
          </h2>
          <div className="mt-8 grid gap-x-8 gap-y-10 sm:grid-cols-2 lg:grid-cols-4">
            {PILLARS.map((p) => (
              <Pillar key={p.title} {...p} />
            ))}
          </div>
        </section>

        <section aria-labelledby="how-title" className="border-t border-line py-12 lg:py-16">
          <h2 id="how-title" className="font-display text-lg font-medium sm:text-xl">
            How it works
          </h2>
          <ol className="mt-8 grid gap-8 sm:grid-cols-3">
            {STEPS.map((s, i) => (
              <li key={s.title} className="flex gap-4">
                <span
                  className="flex size-9 shrink-0 items-center justify-center rounded-full border border-line-strong font-display text-lg font-medium"
                  aria-hidden
                >
                  {i + 1}
                </span>
                <div>
                  <h3 className="font-semibold">{s.title}</h3>
                  <p className="mt-1 text-muted">{s.text}</p>
                </div>
              </li>
            ))}
          </ol>
        </section>
      </main>

      <footer className="relative border-t border-line">
        <div className="mx-auto flex w-full max-w-6xl flex-wrap items-center justify-between gap-x-6 gap-y-3 px-5 pt-6 pb-[max(1.5rem,env(safe-area-inset-bottom))] text-sm text-muted sm:px-8">
          <p>Hisaab: free group expense splitter and shared khata.</p>
          <button
            type="button"
            className="rounded-sm font-medium text-ink underline underline-offset-2 transition hover:opacity-80"
            onClick={() => setLegalOpen(true)}
          >
            Privacy &amp; Terms
          </button>
        </div>
      </footer>

      <PrivacyTermsSheet open={legalOpen} onClose={() => setLegalOpen(false)} />
    </div>
  );
}

const PILLARS: { icon: LucideIcon; title: string; text: string }[] = [
  {
    icon: RefreshCw,
    title: 'Instant sync',
    text: 'Add an expense on your phone and everyone in the group sees it within a second or two, on any device.',
  },
  {
    icon: HandCoins,
    title: 'Settle up in fewer payments',
    text: 'Hisaab nets out who owes whom and suggests as few payments as possible to clear it all, ready to pay over UPI.',
  },
  {
    icon: WifiOff,
    title: 'Works offline',
    text: 'Install it from your browser like an app. It opens without signal, and what you add offline syncs when you are back.',
  },
  {
    icon: ShieldCheck,
    title: 'Private by design',
    text: 'No bank linking and no contacts upload. Your email is never shown to your groups, and sign-in is secured by Firebase Authentication.',
  },
];

const STEPS = [
  { title: 'Make a group', text: 'For a trip, a flat or a dinner. Add friends by name and send them a link to join.' },
  { title: 'Add expenses', text: 'Who paid and who shared it: equally, or exact amounts per person, down to the paisa.' },
  { title: 'Settle up', text: 'See who owes whom at a glance, record payments, and start fresh.' },
];

function Pillar({ icon: Icon, title, text }: { icon: LucideIcon; title: string; text: string }) {
  return (
    <article>
      <span className={cx('flex size-11 items-center justify-center rounded-md bg-accent/15 text-pos')} aria-hidden>
        <Icon className="size-5" />
      </span>
      <h3 className="mt-4 font-semibold">{title}</h3>
      <p className="mt-1.5 text-muted">{text}</p>
    </article>
  );
}
