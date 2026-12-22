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
 *
 * Fluid from a 320px phone to an ultra-wide display: no maximum width, only a
 * gutter that grows with the screen (px-gutter), with type and columns that
 * grow too, so the page always fills the window instead of floating in it.
 */
export function LandingSection() {
  const [legalOpen, setLegalOpen] = useState(false);

  return (
    <div className="relative flex min-h-dvh flex-col">
      {/* Faint ruled paper across the page on wide screens, as on the sign-in screen */}
      <div className="ledger-paper pointer-events-none fixed inset-0 hidden lg:block" aria-hidden />

      <header className="relative flex w-full items-center justify-between gap-2 px-gutter pt-[max(1rem,env(safe-area-inset-top))] lg:pt-6">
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

      <main className="relative w-full flex-1">
        <section
          aria-labelledby="landing-title"
          className="grid gap-10 px-gutter pt-10 pb-14 lg:min-h-[min(calc(100dvh-5.5rem),52rem)] lg:grid-cols-[minmax(0,1fr)_clamp(24rem,30vw,44rem)] lg:items-center lg:gap-[clamp(3rem,6vw,9rem)] lg:py-12"
        >
          <div>
            <p className="text-xs font-semibold tracking-wider text-gold-ink uppercase 2xl:text-sm">
              Free group expense splitter
            </p>
            <h1 id="landing-title" className="mt-3 max-w-[22ch] font-display text-hero font-medium text-balance lg:mt-5">
              Split bills with friends, <span className="text-pos">without the paywall</span>
            </h1>
            <div className="mt-6 grid gap-x-[clamp(2rem,4vw,6rem)] gap-y-7 lg:mt-8 2xl:grid-cols-[minmax(0,1.18fr)_minmax(0,1fr)] 2xl:items-start">
              <p className="max-w-[62ch] text-lead text-muted text-pretty">
                Hisaab is a shared khata for trips, flatmates and dinners. Note who paid what, see who owes whom, and
                settle up in as few payments as possible. Free, with no daily limits.
              </p>
              <ul className="space-y-2.5 2xl:pt-1" aria-label="Free and unlimited">
                {[
                  'Unlimited groups and expenses',
                  'No daily limits, paywall or premium tier',
                  'Works on any phone or laptop, no app store needed',
                ].map((t) => (
                  <li key={t} className="flex items-start gap-2.5 2xl:text-lg">
                    <CircleCheck className="mt-0.5 size-6.5 shrink-0 text-pos 2xl:mt-1" aria-hidden />
                    <span>{t}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>

          <section
            id="get-started"
            aria-label="Sign in or create an account"
            className="scroll-mt-6 rounded-lg border border-line bg-surface p-5 sm:p-8 2xl:p-10"
          >
            <AuthCard />
          </section>
        </section>

        {/* A full-width band, so the page has no empty edges */}
        <section aria-labelledby="pillars-title" className="border-y border-line bg-surface-2/60 px-gutter py-[clamp(3rem,6vw,7rem)]">
          <h2 id="pillars-title" className="max-w-[24ch] font-display text-headline font-medium text-balance">
            Everything a shared khata needs
          </h2>
          <div className="mt-[clamp(2rem,4vw,4rem)] grid gap-[clamp(1rem,2vw,2rem)] sm:grid-cols-2 xl:grid-cols-4">
            {PILLARS.map((p) => (
              <Pillar key={p.title} {...p} />
            ))}
          </div>
        </section>

        <section aria-labelledby="how-title" className="px-gutter py-[clamp(3rem,6vw,7rem)]">
          <h2 id="how-title" className="font-display text-headline font-medium">
            How it works
          </h2>
          <ol className="mt-[clamp(2rem,4vw,4rem)] grid gap-[clamp(1rem,2vw,2rem)] md:grid-cols-3">
            {STEPS.map((s, i) => (
              <li key={s.title} className="rounded-lg border border-line bg-surface p-[clamp(1.25rem,2vw,2.25rem)]">
                <span className="block font-display text-headline font-medium text-gold-ink" aria-hidden>
                  {i + 1}
                </span>
                <h3 className="mt-3 font-semibold 2xl:text-lg">{s.title}</h3>
                <p className="mt-1.5 text-muted 2xl:text-lg">{s.text}</p>
              </li>
            ))}
          </ol>
        </section>
      </main>

      <footer className="relative border-t border-line bg-bg">
        <div className="flex w-full flex-wrap items-center justify-between gap-x-6 gap-y-3 px-gutter pt-6 pb-[max(1.5rem,env(safe-area-inset-bottom))] text-sm text-muted">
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
    <article className="rounded-lg border border-line bg-surface p-[clamp(1.25rem,2vw,2.25rem)]">
      <span className="flex size-11 items-center justify-center rounded-md bg-accent/15 text-pos 2xl:size-14" aria-hidden>
        <Icon className="size-5 2xl:size-6" />
      </span>
      <h3 className="mt-4 font-semibold 2xl:mt-6 2xl:text-lg">{title}</h3>
      <p className="mt-1.5 text-muted 2xl:text-lg">{text}</p>
    </article>
  );
}
