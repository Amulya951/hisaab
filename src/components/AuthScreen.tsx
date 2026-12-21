import { usePrefs } from '../store/usePrefs';
import { AuthCard } from './AuthCard';
import { LandingSection } from './LandingSection';
import { AuthLayout } from './StatusScreens';

/**
 * Signed out. Visitors get the landing page (what Hisaab is, with the sign-in
 * card beside it). Someone who opened an invite link (?join=) skips the pitch:
 * they already know why they're here, so it's straight to the card.
 */
export function AuthScreen() {
  const invited = usePrefs((s) => s.pendingJoin !== null);
  if (invited) {
    return (
      <AuthLayout>
        <AuthCard />
      </AuthLayout>
    );
  }
  return <LandingSection />;
}
