import { useMemo } from 'react';
import { useCloud } from './useCloud';
import { usePrefs } from './usePrefs';
import { computeBalances } from '../lib/balances';
import { simplifyDebts } from '../lib/settle';
import { canEditEntry, isHost, myMemberId } from '../lib/permissions';
import type { Entry, Group, Member, Paise, Transfer } from '../types';

export interface GroupView {
  group: Group;
  uid: string;
  /** My member id in this group ("You"). */
  meId: string;
  isHost: boolean;
  /** People who can be picked for new expenses (not removed). */
  activeMembers: Member[];
  /** Visible (not removed) entries, newest first. */
  entries: Entry[];
  balances: Record<string, Paise>;
  transfers: Transfer[];
  /** Entries saved on this device but not uploaded yet. */
  pendingIds: Set<string>;
  /** "You" for me; profile name for joined people; otherwise the name the host typed. */
  nameOf: (memberId: string) => string;
  /** Like nameOf but never "You", for text sent to others (WhatsApp summary). */
  fullNameOf: (memberId: string) => string;
  photoOf: (memberId: string) => string | null;
  /** Whether this member has linked an account (joined). */
  hasJoined: (memberId: string) => boolean;
  /** Who added an entry, as a display name. */
  addedBy: (entry: Entry) => string | null;
  canEdit: (entry: Entry) => boolean;
  /** memberId → colour index for avatars. */
  tones: Record<string, number>;
}

/**
 * Derived data for the active group. Select raw slices from the stores and
 * derive inside useMemo: Zustand v5 selectors that build new objects on
 * every call would re-render endlessly.
 */
export function useActiveGroupView(): GroupView | null {
  const groups = useCloud((s) => s.groups);
  const allEntries = useCloud((s) => s.entries);
  const allPending = useCloud((s) => s.pending);
  const profiles = useCloud((s) => s.profiles);
  const uid = useCloud((s) => s.user?.uid ?? null);
  const activeGroupId = usePrefs((s) => s.activeGroupId);

  return useMemo(() => {
    const group = groups.find((g) => g.id === activeGroupId) ?? groups[0];
    if (!group || !uid) return null;
    const meId = myMemberId(group, uid) ?? group.hostMemberId;

    const raw = allEntries[group.id] ?? [];
    const entries = raw.filter((e) => !e.deleted);
    const balances = computeBalances(
      group.members.map((m) => m.id),
      entries,
    );

    const byId = new Map(group.members.map((m) => [m.id, m]));
    const joinedUids = new Set(group.memberUids);
    // A spot shows a person's profile only if that account is really in the
    // group (the host can't fake that: only the person can join).
    const profileFor = (m: Member | undefined) => (m?.uid && joinedUids.has(m.uid) ? profiles[m.uid] : undefined);
    const fullNameOf = (id: string) => {
      const m = byId.get(id);
      return profileFor(m)?.name || m?.name || 'Someone';
    };
    const memberIdOfUid = new Map(group.members.filter((m) => m.uid).map((m) => [m.uid!, m.id]));

    return {
      group,
      uid,
      meId,
      isHost: isHost(group, uid),
      activeMembers: group.members.filter((m) => !m.removed),
      entries,
      balances,
      transfers: simplifyDebts(balances),
      pendingIds: new Set(allPending[group.id] ?? []),
      nameOf: (id) => (id === meId ? 'You' : fullNameOf(id)),
      fullNameOf,
      photoOf: (id) => profileFor(byId.get(id))?.photo ?? null,
      hasJoined: (id) => !!profileFor(byId.get(id)) || !!(byId.get(id)?.uid && joinedUids.has(byId.get(id)!.uid!)),
      addedBy: (e) => {
        if (!e.createdBy) return null;
        if (e.createdBy === uid) return 'You';
        const mid = memberIdOfUid.get(e.createdBy);
        return mid ? fullNameOf(mid) : (profiles[e.createdBy]?.name ?? 'Someone');
      },
      canEdit: (e) => canEditEntry(e, group, uid),
      tones: Object.fromEntries(group.members.filter((m) => m.id !== meId).map((m, i) => [m.id, i])),
    } satisfies GroupView;
  }, [groups, allEntries, allPending, profiles, uid, activeGroupId]);
}
