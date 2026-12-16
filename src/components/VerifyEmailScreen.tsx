import { useCallback, useEffect, useRef, useState } from 'react';
import { MailCheck } from 'lucide-react';
import { authErrorMessage, refreshVerification, resendVerification, signOutUser } from '../firebase/auth';
import { usingEmulators } from '../firebase/app';
import { useCloud } from '../store/useCloud';
import { AuthLayout } from './StatusScreens';
import { btn, cx } from './ui/styles';

const RESEND_COOLDOWN = 45;

/**
 * Nothing in the database is reachable until the email is verified (the
 * Firestore rules check it), so nobody can sign up with someone else's
 * address and act as them. Re-checks automatically when the tab regains focus.
 */
export function VerifyEmailScreen() {
  const email = useCloud((s) => s.user?.email ?? '');
  const [checking, setChecking] = useState(false);
  const [message, setMessage] = useState('');
  const [cooldown, setCooldown] = useState(RESEND_COOLDOWN); // an email was just sent at sign-up
  const busy = useRef(false);

  const check = useCallback(async (manual: boolean) => {
    if (busy.current) return;
    busy.current = true;
    if (manual) setChecking(true);
    try {
      const ok = await refreshVerification();
      if (!ok && manual) setMessage('Not verified yet. Tap the link in the email first, then come back.');
    } catch (err) {
      if (manual) setMessage(authErrorMessage(err));
    } finally {
      busy.current = false;
      setChecking(false);
    }
  }, []);

  // Coming back from the email app usually means "I clicked it".
  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState === 'visible') void check(false);
    };
    window.addEventListener('focus', onVisible);
    document.addEventListener('visibilitychange', onVisible);
    const poll = setInterval(onVisible, 8000);
    return () => {
      window.removeEventListener('focus', onVisible);
      document.removeEventListener('visibilitychange', onVisible);
      clearInterval(poll);
    };
  }, [check]);

  useEffect(() => {
    if (cooldown <= 0) return;
    const t = setTimeout(() => setCooldown((c) => c - 1), 1000);
    return () => clearTimeout(t);
  }, [cooldown]);

  const resend = async () => {
    setMessage('');
    try {
      await resendVerification();
      setCooldown(RESEND_COOLDOWN);
      setMessage('Sent again. It can take a minute; check spam too.');
    } catch (err) {
      setMessage(authErrorMessage(err));
    }
  };

  return (
    <AuthLayout subtitle="One last step">
      {/* Its own card on phones; on wider screens the layout already provides one */}
      <div className="rounded-lg border border-line bg-surface p-5 text-center sm:rounded-none sm:border-0 sm:bg-transparent sm:p-0">
        <MailCheck className="mx-auto size-10 text-pos" aria-hidden />
        <h2 className="mt-3 font-display text-lg font-medium">Check your email</h2>
        <p className="mt-2 text-sm text-muted">
          We sent a link to <strong className="break-all text-ink">{email}</strong>. Open it to confirm it's you, then
          come back here.
        </p>
        {usingEmulators && (
          <p className="mt-3 rounded-md bg-surface-2 p-3 text-left text-xs text-muted">
            Local test mode: no real email is sent. Open{' '}
            <a
              className="text-ink underline"
              href="http://127.0.0.1:9099/emulator/v1/projects/demo-hisaab/oobCodes"
              target="_blank"
              rel="noreferrer"
            >
              the emulator's link list
            </a>{' '}
            and visit the newest <code>oobLink</code>.
          </p>
        )}
      </div>

      {message && (
        <p className="mt-4 text-center text-sm" role="status">
          {message}
        </p>
      )}

      <div className="mt-6 space-y-3">
        <button type="button" className={cx(btn.primary, 'w-full')} onClick={() => check(true)} disabled={checking}>
          {checking ? 'Checking…' : "I've verified my email"}
        </button>
        <button type="button" className={cx(btn.secondary, 'w-full')} onClick={resend} disabled={cooldown > 0}>
          {cooldown > 0 ? `Resend email (${cooldown}s)` : 'Resend email'}
        </button>
        <button
          type="button"
          className="mx-auto block pt-2 text-sm font-medium text-muted underline-offset-2 hover:text-ink hover:underline"
          onClick={() => void signOutUser()}
        >
          Use a different email
        </button>
      </div>
    </AuthLayout>
  );
}
