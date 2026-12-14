import { create } from 'zustand';
import type { Entry, Group, Profile } from '../types';

export type AuthStatus = 'loading' | 'signedOut' | 'unverified' | 'ready';

/**
 * Live mirror of the signed-in user's Firestore data, kept up to date by
 * firebase/sync.ts. Components read from here; all writes go through
 * firebase/actions.ts (Firestore then echoes them back here instantly, even
 * offline).
 */
export interface CloudState {
  status: AuthStatus;
  user: { uid: string; email: string; displayName: string | null } | null;
  /** Profiles of everyone in my groups (including me), by uid. */
  profiles: Record<string, Profile>;
  groups: Group[];
  groupsLoaded: boolean;
  /** All entries (including removed ones) by group id, newest first. */
  entries: Record<string, Entry[]>;
  /** Ids of entries saved on this device but not yet uploaded, by group id. */
  pending: Record<string, string[]>;
  online: boolean;
}

export const emptyData = {
  profiles: {},
  groups: [],
  groupsLoaded: false,
  entries: {},
  pending: {},
} satisfies Partial<CloudState>;

export const useCloud = create<CloudState>()(() => ({
  status: 'loading',
  user: null,
  ...emptyData,
  online: typeof navigator === 'undefined' ? true : navigator.onLine,
}));

/** Current account id; throws if signed out (only call from signed-in UI). */
export function currentUid(): string {
  const uid = useCloud.getState().user?.uid;
  if (!uid) throw new Error('Not signed in');
  return uid;
}
