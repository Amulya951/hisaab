import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

export type Theme = 'dark' | 'light';

/**
 * Per-device preferences only. Shared data (groups, expenses) lives in
 * Firestore; see store/useCloud.ts.
 *
 * Note: v1 kept everything under the "hisaab" key. That key is deliberately
 * left untouched here so its groups can be moved into your account
 * (lib/migrate.ts) and never lost.
 */
interface Prefs {
  theme: Theme;
  activeGroupId: string | null;
  /**
   * Token from an invite link (?join=…) opened on this device. Kept until the
   * person has signed up / verified their email and accepted or declined.
   */
  pendingJoin: string | null;
  /**
   * Someone was signed in on this device when it was last used. While the
   * session is being restored, they see the app's shape; anyone else sees the
   * landing page straight away instead of a loading screen.
   */
  signedInHint: boolean;
  setTheme: (t: Theme) => void;
  setActiveGroup: (id: string | null) => void;
  setPendingJoin: (token: string | null) => void;
  setSignedInHint: (signedIn: boolean) => void;
}

/**
 * First-run theme. New visitors get light, the primary theme. Someone coming
 * from v1 keeps what they had there (v1 defaulted to dark). Anyone who has used
 * v2 already has their theme saved under "hisaab-prefs", which overrides this.
 * index.html's no-flash script makes the same decision before first paint.
 */
function initialTheme(): Theme {
  try {
    const v1 = localStorage.getItem('hisaab');
    if (v1 === null) return 'light';
    return JSON.parse(v1)?.state?.theme === 'light' ? 'light' : 'dark';
  } catch {
    return 'light';
  }
}

function hasSavedPrefs(): boolean {
  try {
    return localStorage.getItem('hisaab-prefs') !== null;
  } catch {
    return false;
  }
}

export const usePrefs = create<Prefs>()(
  persist(
    (set) => ({
      theme: initialTheme(),
      activeGroupId: null,
      pendingJoin: null,
      // Devices that used Hisaab before this hint existed may well be signed in.
      signedInHint: hasSavedPrefs(),
      setTheme: (theme) => set({ theme }),
      setActiveGroup: (activeGroupId) => set({ activeGroupId }),
      setPendingJoin: (pendingJoin) => set({ pendingJoin }),
      setSignedInHint: (signedInHint) => set({ signedInHint }),
    }),
    {
      name: 'hisaab-prefs', // also read by the no-flash theme script in index.html
      version: 1,
      storage: createJSONStorage(() => localStorage),
      partialize: (s) => ({
        theme: s.theme,
        activeGroupId: s.activeGroupId,
        pendingJoin: s.pendingJoin,
        signedInHint: s.signedInHint,
      }),
    },
  ),
);
