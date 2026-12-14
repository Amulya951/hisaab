import type { Entry, Group, Member } from '../types';

/**
 * Moves v1 (this-device-only) data into the shared-account model.
 *
 * v1 stored everything in localStorage, with a fixed member id "me" in every
 * group. On first sign-in those groups are uploaded with you as the host,
 * "me" linked to your account and renamed to your name, and every friend kept
 * as a "not joined yet" person you can send a personal invite to.
 */

/** v1's fixed id for the device owner. Kept as the member id so old entries still match. */
export const LEGACY_ME_ID = 'me';

export interface LegacyMember {
  id: string;
  name: string;
  removed?: boolean;
  upiId?: string;
}

export interface LegacyGroup {
  id: string;
  name: string;
  members: LegacyMember[];
  createdAt: number;
}

export interface LegacyState {
  groups: LegacyGroup[];
  entries: Entry[];
}

/** Reads v1 data from the persisted-store JSON, tolerating anything malformed. */
export function readLegacyState(json: string | null): LegacyState | null {
  if (!json) return null;
  try {
    const state = JSON.parse(json)?.state;
    if (!state || !Array.isArray(state.groups) || !Array.isArray(state.entries)) return null;
    const groups = state.groups.filter(
      (g: unknown): g is LegacyGroup =>
        typeof g === 'object' && g !== null && typeof (g as LegacyGroup).id === 'string' && Array.isArray((g as LegacyGroup).members),
    );
    if (groups.length === 0) return null;
    return { groups, entries: state.entries as Entry[] };
  } catch {
    return null;
  }
}

export function migrateLegacy(
  legacy: LegacyState,
  opts: { uid: string; name: string; newToken: () => string },
): { groups: Group[]; entries: Entry[] } {
  const groups: Group[] = legacy.groups.map((g) => {
    const members: Member[] = g.members.map((m, i) => ({
      id: m.id,
      name: m.id === LEGACY_ME_ID ? opts.name : m.name,
      uid: m.id === LEGACY_ME_ID ? opts.uid : null,
      removed: m.id === LEGACY_ME_ID ? false : !!m.removed,
      // "me" first, everyone else in their original order
      order: m.id === LEGACY_ME_ID ? 0 : i + 1,
      ...(m.upiId ? { upiId: m.upiId } : {}),
    }));
    if (!members.some((m) => m.id === LEGACY_ME_ID)) {
      members.unshift({ id: LEGACY_ME_ID, name: opts.name, uid: opts.uid, removed: false, order: 0 });
    }
    return {
      id: g.id,
      name: (g.name || 'Untitled group').slice(0, 60),
      hostUid: opts.uid,
      hostMemberId: LEGACY_ME_ID,
      memberUids: [opts.uid],
      members: members.sort((a, b) => a.order - b.order),
      inviteToken: opts.newToken(),
      createdAt: g.createdAt || Date.now(),
      updatedAt: Date.now(),
    };
  });

  const known = new Set(groups.map((g) => g.id));
  const entries: Entry[] = legacy.entries
    .filter((e) => known.has(e.groupId))
    .map((e) => ({
      ...e,
      createdBy: opts.uid,
      updatedAt: e.createdAt,
      updatedBy: opts.uid,
      deleted: false,
    }));

  return { groups, entries };
}
