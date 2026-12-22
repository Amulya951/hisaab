import { create } from 'zustand';
import type { Entry, Group, Profile, Settlement } from '../types';

export type AuthStatus = 'loading' | 'signedOut' | 'unverified' | 'ready';

/** How many entries of the open group's history are followed at first, and per "Load older entries". */
export const ENTRY_PAGE = 50;

/** Paging of the open group's history. Only the newest `limit` entries are followed live. */
export interface HistoryPaging {
  groupId: string | null;
  limit: number;
  /** The server has entries older than the ones loaded. */
  hasMore: boolean;
  /** A bigger page has been asked for and hasn't arrived yet. */
  loadingMore: boolean;
  /** The server (not just this device's offline copy) has answered for the current page. */
  synced: boolean;
}

/**
 * Live mirror of the signed-in user's Firestore data, kept up to date by
 * firebase/sync.ts. Components read from here; all writes go through
 * firebase/actions.ts (Firestore then echoes them back here instantly, even
 * offline).
 *
 * Read costs: every group document is followed (one read per group, and it
 * carries the group's running balances), but entries and group-mates'
 * profiles only for the group that is open.
 */
export interface CloudState {
  status: AuthStatus;
  user: { uid: string; email: string; displayName: string | null } | null;
  /** Profiles seen so far (me, and people in groups I've opened), by uid. Kept across group switches. */
  profiles: Record<string, Profile>;
  groups: Group[];
  groupsLoaded: boolean;
  /**
   * Loaded entries (including removed ones) by group id, newest first. Only
   * the open group's list is live; a group opened earlier keeps its last list
   * so switching back is instant, and it is refreshed as soon as it reopens.
   */
  entries: Record<string, Entry[]>;
  /** Ids of entries saved on this device but not yet uploaded, by group id. */
  pending: Record<string, string[]>;
  history: HistoryPaging;
  /** Payments waiting to be confirmed in the open group, however old (not just the loaded page). */
  waiting: { groupId: string | null; list: Settlement[] };
  online: boolean;
  /** Follow the next ENTRY_PAGE older entries of the open group. */
  loadMoreEntries: () => void;
}

const firstPage = (groupId: string | null): HistoryPaging => ({
  groupId,
  limit: ENTRY_PAGE,
  hasMore: false,
  loadingMore: false,
  synced: false,
});

export const emptyData = {
  profiles: {},
  groups: [],
  groupsLoaded: false,
  entries: {},
  pending: {},
  history: firstPage(null),
  waiting: { groupId: null, list: [] },
} satisfies Partial<CloudState>;

export const useCloud = create<CloudState>()((set) => ({
  status: 'loading',
  user: null,
  ...emptyData,
  online: typeof navigator === 'undefined' ? true : navigator.onLine,
  loadMoreEntries: () =>
    set((s) =>
      s.history.hasMore && !s.history.loadingMore
        ? { history: { ...s.history, limit: s.history.limit + ENTRY_PAGE, loadingMore: true } }
        : {},
    ),
}));

/** Paging state for a group that has just been opened. */
export const newHistoryPaging = firstPage;

/**
 * The group on screen: the one picked last on this device, else the first.
 * Shared by the screen (useGroupView) and the sync layer, so both agree on
 * which group's history to follow.
 */
export function activeGroupOf(groups: readonly Group[], activeGroupId: string | null): Group | undefined {
  return groups.find((g) => g.id === activeGroupId) ?? groups[0];
}

/** Current account id; throws if signed out (only call from signed-in UI). */
export function currentUid(): string {
  const uid = useCloud.getState().user?.uid;
  if (!uid) throw new Error('Not signed in');
  return uid;
}
