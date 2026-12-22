import type { Entry, Group, Settlement } from '../types';

/**
 * Payments wait to be confirmed. Anyone can write "I paid Hema ₹300", so
 * until Hema says it arrived it's only a claim: it counts towards the
 * balances straight away, but is marked as waiting, and the person who paid
 * can't leave the group (lib/leave.ts). If Hema says it never came, it's
 * removed and the debt is back. firestore.rules enforces all of this.
 */

/** Saved, but nobody has said the money arrived. Payments from before this existed aren't waiting. */
export const isWaiting = (e: Entry | null | undefined): e is Settlement =>
  !!e && e.kind === 'settlement' && !e.deleted && e.confirmedBy === null;

/** The person who received the money has an account in the group, so they can answer for themselves. */
export function receiverCanAnswer(group: Pick<Group, 'members' | 'memberUids'>, to: string): boolean {
  const uid = group.members.find((m) => m.id === to)?.uid;
  return !!uid && group.memberUids.includes(uid);
}

/**
 * Who can say a payment arrived: whoever received it. The host can too, but
 * not for a payment the host made, unless the receiver can't answer. If the
 * person recording a payment could confirm it, it's confirmed from the start.
 */
export function canConfirm(
  group: Pick<Group, 'members' | 'memberUids' | 'hostUid' | 'hostMemberId'>,
  payment: Pick<Settlement, 'from' | 'to'>,
  uid: string,
): boolean {
  if (group.members.find((m) => m.id === payment.to)?.uid === uid) return true;
  return group.hostUid === uid && (payment.from !== group.hostMemberId || !receiverCanAnswer(group, payment.to));
}

/** How a change to an entry moves the group's count of waiting payments (kept per payer), or null. */
export function waitingDelta(before: Entry | null, after: Entry): { from: string; by: 1 | -1 } | null {
  const was = isWaiting(before);
  const is = isWaiting(after);
  if (was === is || after.kind !== 'settlement') return null;
  return { from: after.from, by: is ? 1 : -1 };
}

/** Some payment in this group is waiting. */
export const hasWaiting = (group: Pick<Group, 'unconfirmed'>): boolean =>
  Object.values(group.unconfirmed ?? {}).some((n) => n > 0);
