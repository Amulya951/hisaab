import type { Entry, Group } from '../types';

/**
 * Who may do what. The UI uses these to show/hide buttons; firestore.rules
 * enforces the same rules on the server, so hiding a button is never the
 * only protection.
 */

export const isHost = (group: Pick<Group, 'hostUid'>, uid: string | null | undefined): boolean =>
  !!uid && group.hostUid === uid;

/** The group member that belongs to this account, if they have joined. */
export function myMemberId(group: Pick<Group, 'members'>, uid: string | null | undefined): string | null {
  if (!uid) return null;
  return group.members.find((m) => m.uid === uid && !m.removed)?.id ?? null;
}

/** Edit or remove an expense/payment: only whoever added it, or the host. */
export function canEditEntry(entry: Pick<Entry, 'createdBy'>, group: Pick<Group, 'hostUid'>, uid: string | null | undefined): boolean {
  if (!uid) return false;
  return entry.createdBy === uid || group.hostUid === uid;
}

/** Rename/delete the group, add/remove/rename people, create personal invites. */
export const canManageGroup = isHost;
