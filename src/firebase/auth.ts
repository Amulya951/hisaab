import {
  EmailAuthProvider,
  createUserWithEmailAndPassword,
  reauthenticateWithCredential,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signOut,
  updatePassword,
  updateProfile,
} from 'firebase/auth';
import { clearIndexedDbPersistence, terminate } from 'firebase/firestore';
import { fb } from './app';
import { pauseSync } from './sync';

/**
 * Email + password accounts only.
 *
 * Account safety:
 *  - Passwords are never seen or stored by Hisaab. Firebase stores only a
 *    salted hash (scrypt) and rate-limits guessing (auth/too-many-requests).
 *  - The email must be verified before ANY data access (enforced in
 *    firestore.rules), so nobody can sign up with your address and act as you.
 *  - Changing your password signs out every other device (Firebase revokes
 *    their sessions on password change).
 */

export const MIN_PASSWORD = 8;

export async function signUp(name: string, email: string, password: string): Promise<void> {
  const { auth } = fb();
  const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
  await updateProfile(cred.user, { displayName: name.trim() });
  await sendEmailVerification(cred.user);
  // The Firestore profile is created after verification (rules require it).
}

export async function signIn(email: string, password: string): Promise<void> {
  await signInWithEmailAndPassword(fb().auth, email.trim(), password);
}

export async function resendVerification(): Promise<void> {
  const user = fb().auth.currentUser;
  if (user) await sendEmailVerification(user);
}

/**
 * Re-checks whether the email has been verified. Forcing a new ID token
 * matters: Firestore rules read `email_verified` from the token, and the old
 * token still says false until refreshed.
 */
export async function refreshVerification(): Promise<boolean> {
  const user = fb().auth.currentUser;
  if (!user) return false;
  await user.reload();
  if (!user.emailVerified) return false;
  await user.getIdToken(true); // triggers onIdTokenChanged → sync starts
  return true;
}

export async function resetPassword(email: string): Promise<void> {
  await sendPasswordResetEmail(fb().auth, email.trim());
}

/** Requires the current password (re-authentication), then signs out other devices. */
export async function changePassword(current: string, next: string): Promise<void> {
  const user = fb().auth.currentUser;
  if (!user?.email) throw new Error('Not signed in');
  await reauthenticateWithCredential(user, EmailAuthProvider.credential(user.email, current));
  await updatePassword(user, next);
}

/**
 * Signs out AND wipes this device's offline copy of your groups, so the next
 * person to use this browser can't see cached data. Reloads the page after.
 */
export async function signOutUser(): Promise<void> {
  const { auth, db } = fb();
  pauseSync();
  try {
    await signOut(auth);
    await terminate(db);
    await clearIndexedDbPersistence(db);
  } catch (err) {
    console.error(err); // e.g. another tab still has the cache open; the reload still signs this tab out
  } finally {
    location.reload();
  }
}

/**
 * Friendly messages. Sign-in failures are deliberately vague ("email or
 * password is wrong") so the app never reveals which emails have accounts.
 */
export function authErrorMessage(err: unknown): string {
  const code = (err as { code?: string })?.code ?? '';
  switch (code) {
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
    case 'auth/invalid-login-credentials':
      return 'Email or password is wrong.';
    case 'auth/email-already-in-use':
      return 'An account with this email already exists. Sign in instead.';
    case 'auth/invalid-email':
      return 'That email address doesn’t look right.';
    case 'auth/weak-password':
    case 'auth/password-does-not-meet-requirements':
      return `Choose a stronger password (at least ${MIN_PASSWORD} characters).`;
    case 'auth/too-many-requests':
      return 'Too many attempts. Wait a few minutes, or reset your password.';
    case 'auth/network-request-failed':
      return 'You’re offline. Connect to the internet and try again.';
    case 'auth/requires-recent-login':
      return 'Please sign in again, then retry.';
    case 'auth/user-disabled':
      return 'This account has been disabled.';
    default:
      return 'Something went wrong. Please try again.';
  }
}
