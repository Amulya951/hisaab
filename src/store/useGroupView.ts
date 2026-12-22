import { useMemo } from 'react';
import { activeGroupOf, useCloud } from './useCloud';
import { usePrefs } from './usePrefs';
import { readLedger, summarizeLedger } from '../lib/ledger';
import { simplifyDebts } from '../lib/settle';
import { canEditEntry, isHost, myMemberId } from '../lib/permissions';
import { canConfirm, receiverCanAnswer } from '../lib/payments';
import { pastMembers, peopleWithMoney } from '../lib/leave';
import type { Entry, Group, Member, Paise, Settlement, Transfer } from '../types';

export interface GroupView {
  group: Group;
  uid: string;
  /** My member id in this group ("You"). */
  meId: string;
  isHost: boolean;
  /** People who can be picked for new expenses (not removed). */
  activeMembers: Member[];
  /** activeMembers, plus anyone who has gone but still owes or is owed money. */
  moneyMembers: Member[];
  /** Payments nobody has confirmed yet, newest first. */
  waiting: Settlement[];
  /** Those that are mine to answer: paid to me, or (as host) to someone who can't answer. */
  toConfirm: Settlement[];
  /** I may say whether this payment arrived. */
  canConfirm: (p: Settlement) => boolean;
  /** People who left or were removed, latest first. */
  pastMembers: Member[];
  /** "Left" or "Removed" for someone no longer in the group, else null. */
  goneLabel: (memberId: string) => 'Left' | 'Removed' | null;
  /** Visible (not removed) entries loaded so far, newest first. May be only the newest page. */
  entries: Entry[];
  balances: Record<string, Paise>;
  transfers: Transfer[];
  /** Expenses + payments in the whole group (not just the loaded page). */
  entryCount: number;
  /** Expenses in the whole group. */
  expenseCount: number;
  /** Total of those expenses, in paise. */
  totalSpent: Paise;
  /**
   * Balances can be shown: the group document carries running totals (one
   * read, no history needed), or its full history has arrived.
   */
  ledgerReady: boolean;
  /** The loaded entries are the group's whole history (confirmed by the server). */
  historyComplete: boolean;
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
 *
 * Balances and totals come from the group document's running totals
 * (lib/ledger.ts) whenever it has them, so they are right even though only
 * the newest page of history is loaded. A group created before those totals
 * existed is added up from its history instead, which is then loaded in full
 * (firebase/sync.ts) until the app has stored its totals once.
 */
export function useActiveGroupView(): GroupView | null {
  const groups = useCloud((s) => s.groups);
  const allEntries = useCloud((s) => s.entries);
  const allPending = useCloud((s) => s.pending);
  const history = useCloud((s) => s.history);
  const profiles = useCloud((s) => s.profiles);
  const waitingNow = useCloud((s) => s.waiting);
  const uid = useCloud((s) => s.user?.uid ?? null);
  const activeGroupId = usePrefs((s) => s.activeGroupId);

  return useMemo(() => {
    const group = activeGroupOf(groups, activeGroupId);
    if (!group || !uid) return null;
    const meId = myMemberId(group, uid) ?? group.hostMemberId;

    const loaded = allEntries[group.id];
    const raw = loaded ?? [];
    const entries = raw.filter((e) => !e.deleted);
    const memberIds = group.members.map((m) => m.id);

    // Running totals from the group document, else added up from the history.
    const stored = readLedger(group);
    const ledger = stored ?? summarizeLedger(memberIds, raw);
    const balances: Record<string, Paise> = stored
      ? { ...Object.fromEntries(memberIds.map((id) => [id, 0])), ...stored.balances }
      : ledger.balances;
    const waiting = waitingNow.groupId === group.id ? waitingNow.list : [];
    const paging = history.groupId === group.id ? history : null;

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
      moneyMembers: peopleWithMoney(group, balances),
      pastMembers: pastMembers(group),
      waiting,
      toConfirm: waiting.filter((p) => canConfirm(group, p, uid) && (p.to === meId || !receiverCanAnswer(group, p.to))),
      canConfirm: (p) => canConfirm(group, p, uid),
      goneLabel: (id) => {
        const m = byId.get(id);
        return m?.removed ? (m.leftAt ? 'Left' : 'Removed') : null;
      },
      entries,
      balances,
      transfers: simplifyDebts(balances),
      entryCount: ledger.entryCount,
      expenseCount: ledger.expenseCount,
      totalSpent: ledger.totalSpent,
      ledgerReady: stored !== null || loaded !== undefined,
      historyComplete: loaded !== undefined && paging !== null && paging.synced && !paging.hasMore,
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
  }, [groups, allEntries, allPending, history, profiles, waitingNow, uid, activeGroupId]);
}
