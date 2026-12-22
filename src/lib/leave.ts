import type { Entry, Group, Member, Paise } from '../types';

/**
 * Whether someone can leave a group right now. The rules make the final
 * decision (firestore.rules → leaveGroup); this explains it first, so nobody
 * is asked "are you sure?" only to be refused.
 */
export type LeaveCheck =
  | { kind: 'ok' }
  /** The host manages the group, so can't walk away from it. */
  | { kind: 'host' }
  /** Positive: is owed money. Negative: owes money. */
  | { kind: 'unsettled'; balance: Paise }
  /** A payment they made is waiting for the receiver to confirm it (lib/payments.ts). */
  | { kind: 'unconfirmed' }
  /** Changes made on this device haven't reached the server yet. */
  | { kind: 'unsynced' }
  /** An older group whose running balances haven't been stored yet: nothing for the server to check. */
  | { kind: 'notReady' }
  | { kind: 'offline' };

export function checkLeave(
  group: Pick<Group, 'hostUid' | 'balances' | 'unconfirmed'>,
  me: { uid: string; memberId: string },
  now: { online: boolean; unsynced: boolean },
): LeaveCheck {
  if (group.hostUid === me.uid) return { kind: 'host' };
  // The balance first: it's the thing the person can do something about.
  const balance = group.balances?.[me.memberId] ?? 0;
  if (balance !== 0) return { kind: 'unsettled', balance };
  if (group.unconfirmed?.[me.memberId]) return { kind: 'unconfirmed' };
  if (!now.online) return { kind: 'offline' };
  if (!group.balances) return { kind: 'notReady' };
  if (now.unsynced) return { kind: 'unsynced' };
  return { kind: 'ok' };
}

/** People no longer in the group (left, or removed by the host), most recently left first. */
export const pastMembers = (group: Pick<Group, 'members'>): Member[] =>
  group.members.filter((m) => m.removed).sort((a, b) => (b.leftAt ?? 0) - (a.leftAt ?? 0));

/**
 * People whose money matters now: everyone in the group, plus anyone who has
 * gone but whose balance isn't zero. That happens when an expense saved
 * offline arrives after they left, or an old one is edited. Hiding them would
 * leave the others with money nobody can see is owed.
 */
export const peopleWithMoney = (group: Pick<Group, 'members'>, balances: Record<string, Paise>): Member[] =>
  group.members.filter((m) => !m.removed || (balances[m.id] ?? 0) !== 0);

/** Ids of everyone a payment or expense moves money for. */
export const peopleIn = (e: Pick<Entry, 'kind'> & Partial<{ paidBy: string; shares: Record<string, Paise>; from: string; to: string }>): string[] =>
  e.kind === 'expense' ? [...new Set([e.paidBy!, ...Object.keys(e.shares ?? {})])] : [e.from!, e.to!];
