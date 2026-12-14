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
  setTheme: (t: Theme) => void;
  setActiveGroup: (id: string | null) => void;
  setPendingJoin: (token: string | null) => void;
}

/** Carries the theme over from v1 the first time this runs. */
function legacyTheme(): Theme {
  try {
    return JSON.parse(localStorage.getItem('hisaab') ?? '{}')?.state?.theme === 'light' ? 'light' : 'dark';
  } catch {
    return 'dark';
  }
}

export const usePrefs = create<Prefs>()(
  persist(
    (set) => ({
      theme: legacyTheme(),
      activeGroupId: null,
      pendingJoin: null,
      setTheme: (theme) => set({ theme }),
      setActiveGroup: (activeGroupId) => set({ activeGroupId }),
      setPendingJoin: (pendingJoin) => set({ pendingJoin }),
    }),
    {
      name: 'hisaab-prefs', // also read by the no-flash theme script in index.html
      version: 1,
      storage: createJSONStorage(() => localStorage),
      partialize: (s) => ({ theme: s.theme, activeGroupId: s.activeGroupId, pendingJoin: s.pendingJoin }),
    },
  ),
);
