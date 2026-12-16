import { useState, type FormEvent } from 'react';
import { Eye, EyeOff, Mail, UserPlus } from 'lucide-react';
import { MIN_PASSWORD, authErrorMessage, resetPassword, signIn, signUp } from '../firebase/auth';
import { usePrefs } from '../store/usePrefs';
import { btn, cx, input, label } from './ui/styles';

type Mode = 'signin' | 'signup' | 'reset';

/**
 * Email + password only: sign in, create an account, or reset a password.
 * Shown on the landing page, or on its own for someone opening an invite link.
 */
export function AuthCard() {
  const invited = usePrefs((s) => s.pendingJoin !== null);
  const [mode, setMode] = useState<Mode>(invited ? 'signup' : 'signin');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const switchTo = (m: Mode) => {
    setMode(m);
    setError('');
    setNotice('');
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setNotice('');
    if (!email.trim()) return setError('Enter your email.');
    if (mode === 'signup' && !name.trim()) return setError('Enter your name, so friends know who you are.');
    if (mode !== 'reset' && !password) return setError('Enter your password.');
    if (mode === 'signup' && password.length < MIN_PASSWORD) {
      return setError(`Use at least ${MIN_PASSWORD} characters for your password.`);
    }

    setBusy(true);
    try {
      if (mode === 'signin') await signIn(email, password);
      else if (mode === 'signup') await signUp(name, email, password);
      else {
        await resetPassword(email);
        // Same message whether or not the account exists, so this form can't
        // be used to find out who has an account.
        setNotice(`If there's an account for ${email.trim()}, a reset link is on its way. Check spam too.`);
      }
      // Success: the auth listener moves the app on to the next screen.
    } catch (err) {
      setError(authErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      {invited && mode !== 'reset' && (
        <p className="mb-5 flex items-start gap-2 rounded-md bg-accent/15 p-3 text-sm text-ink">
          <UserPlus className="mt-0.5 size-4 shrink-0 text-pos" aria-hidden />
          <span>
            You've been invited to a group. {mode === 'signup' ? 'Create an account' : 'Sign in'} to join it.
          </span>
        </p>
      )}

      {mode !== 'reset' ? (
        <div role="tablist" aria-label="Account" className="mb-6 grid grid-cols-2 rounded-md bg-surface-2 p-1">
          {(['signin', 'signup'] as const).map((m) => (
            <button
              key={m}
              type="button"
              role="tab"
              aria-selected={mode === m}
              onClick={() => switchTo(m)}
              className={cx(
                'h-10 rounded-sm text-sm font-semibold transition active:scale-[.98]',
                mode === m ? 'bg-surface text-ink ring-1 ring-line' : 'text-muted hover:text-ink',
              )}
            >
              {m === 'signin' ? 'Sign in' : 'Create account'}
            </button>
          ))}
        </div>
      ) : (
        <div className="mb-6">
          <h2 className="font-display text-lg font-medium">Reset your password</h2>
          <p className="mt-1 text-sm text-muted">We'll email you a link to choose a new one.</p>
        </div>
      )}

      <form onSubmit={submit} className="space-y-4" noValidate>
        {mode === 'signup' && (
          <div>
            <label htmlFor="auth-name" className={label}>
              Your name
            </label>
            <input
              id="auth-name"
              className={input}
              value={name}
              onChange={(e) => setName(e.target.value)}
              autoComplete="name"
              maxLength={40}
              placeholder="As your friends know you"
            />
          </div>
        )}

        <div>
          <label htmlFor="auth-email" className={label}>
            Email
          </label>
          <input
            id="auth-email"
            className={input}
            type="email"
            inputMode="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            autoComplete={mode === 'signup' ? 'email' : 'username'}
            autoCapitalize="none"
            spellCheck={false}
            placeholder="you@example.com"
          />
        </div>

        {mode !== 'reset' && (
          <div>
            <div className="flex items-baseline justify-between">
              <label htmlFor="auth-password" className={label}>
                Password
              </label>
              {mode === 'signin' && (
                <button
                  type="button"
                  className="mb-2 rounded-sm text-xs font-medium text-muted underline-offset-2 transition hover:text-ink hover:underline active:opacity-70"
                  onClick={() => switchTo('reset')}
                >
                  Forgot password?
                </button>
              )}
            </div>
            <div className="relative">
              <input
                id="auth-password"
                className={cx(input, 'pr-12')}
                type={showPassword ? 'text' : 'password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
                placeholder={mode === 'signup' ? `At least ${MIN_PASSWORD} characters` : ''}
              />
              <button
                type="button"
                className={cx(btn.icon, 'absolute top-1 right-1')}
                onClick={() => setShowPassword((s) => !s)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
              >
                {showPassword ? <EyeOff className="size-5" /> : <Eye className="size-5" />}
              </button>
            </div>
          </div>
        )}

        {error && (
          <p className="text-sm text-danger" role="alert">
            {error}
          </p>
        )}
        {notice && (
          <p className="flex gap-2 rounded-md bg-surface-2 p-3 text-sm" role="status">
            <Mail className="mt-0.5 size-4 shrink-0 text-muted" /> {notice}
          </p>
        )}

        <button type="submit" className={cx(btn.primary, 'w-full')} disabled={busy}>
          {busy ? 'Please wait…' : mode === 'signin' ? 'Sign in' : mode === 'signup' ? 'Create account' : 'Send reset link'}
        </button>

        {mode === 'reset' && (
          <button type="button" className={cx(btn.secondary, 'w-full')} onClick={() => switchTo('signin')}>
            Back to sign in
          </button>
        )}
      </form>

      <p className="mt-8 text-center text-xs text-muted">
        {mode === 'signup'
          ? "We'll email you a link to confirm it's really you."
          : 'Passwords are handled by Firebase Authentication and never stored by Hisaab.'}
      </p>
    </>
  );
}
