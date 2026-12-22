import type { DocumentData } from 'firebase/firestore';
import type { Entry, Group, Member, Profile } from '../types';
import { readLedger } from '../lib/ledger';

/**
 * Firestore document ⇄ app type conversion.
 *
 * Groups store members as a map (memberId → member) because the security
 * rules need to look people up by id; the app wants a sorted array.
 */

export type MemberDoc = Omit<Member, 'id'>;

/**
 * Times are milliseconds in the app. Older documents store them as numbers
 * (the device's clock); newer ones as Firestore server timestamps. Read with
 * `serverTimestamps: 'estimate'`, a write that hasn't reached the server yet
 * gives the local estimate. Anything else reads as 0.
 */
export function toMillis(v: unknown): number {
  if (typeof v === 'number') return Number.isFinite(v) ? v : 0;
  if (v && typeof v === 'object' && typeof (v as { toMillis?: unknown }).toMillis === 'function') {
    return (v as { toMillis: () => number }).toMillis();
  }
  return 0;
}

export function membersToMap(members: Member[]): Record<string, MemberDoc> {
  return Object.fromEntries(
    members.map(({ id, ...m }) => [id, { name: m.name, uid: m.uid, removed: m.removed, order: m.order, ...(m.upiId ? { upiId: m.upiId } : {}) }]),
  );
}

export function docToGroup(id: string, d: DocumentData): Group {
  const members: Member[] = Object.entries((d.members ?? {}) as Record<string, MemberDoc>)
    .map(([mid, m]) => ({
      id: mid,
      name: String(m.name ?? ''),
      uid: m.uid ?? null,
      removed: !!m.removed,
      order: Number(m.order ?? 0),
      ...(m.leftAt !== undefined ? { leftAt: toMillis(m.leftAt) } : {}),
      ...(m.upiId ? { upiId: m.upiId } : {}),
    }))
    .sort((a, b) => a.order - b.order || a.id.localeCompare(b.id));
  // Running totals only when they are all there and add up; otherwise the
  // group is treated as one created before they existed.
  const ledger = readLedger(d);
  return {
    id,
    name: String(d.name ?? ''),
    hostUid: String(d.hostUid ?? ''),
    hostMemberId: String(d.hostMemberId ?? ''),
    memberUids: Array.isArray(d.memberUids) ? d.memberUids : [],
    members,
    inviteToken: String(d.inviteToken ?? ''),
    createdAt: toMillis(d.createdAt),
    updatedAt: toMillis(d.updatedAt),
    ...(ledger ?? {}),
    ...(d.unconfirmed ? { unconfirmed: d.unconfirmed as Record<string, number> } : {}),
  };
}

export function groupToDoc(g: Group): DocumentData {
  return {
    name: g.name,
    hostUid: g.hostUid,
    hostMemberId: g.hostMemberId,
    memberUids: g.memberUids,
    members: membersToMap(g.members),
    inviteToken: g.inviteToken,
    createdAt: g.createdAt,
    updatedAt: g.updatedAt,
    ...(g.balances
      ? { balances: g.balances, entryCount: g.entryCount ?? 0, expenseCount: g.expenseCount ?? 0, totalSpent: g.totalSpent ?? 0 }
      : {}),
  };
}

export function docToEntry(id: string, d: DocumentData): Entry {
  return {
    ...(d as Omit<Entry, 'id'>),
    id,
    createdAt: toMillis(d.createdAt),
    ...(d.updatedAt !== undefined ? { updatedAt: toMillis(d.updatedAt) } : {}),
    ...(d.confirmedAt ? { confirmedAt: toMillis(d.confirmedAt) } : {}),
    ...(d.deletedAt !== undefined ? { deletedAt: d.deletedAt === null ? null : toMillis(d.deletedAt) } : {}),
  } as Entry;
}

/** The document never stores its own id (the rules only allow known fields). */
export function entryToDoc(e: Entry): DocumentData {
  const { id: _id, ...rest } = e;
  // Firestore rejects `undefined` values; drop optional fields that aren't set.
  return Object.fromEntries(Object.entries(rest).filter(([, v]) => v !== undefined));
}

export function docToProfile(uid: string, d: DocumentData | undefined): Profile | null {
  if (!d) return null;
  return { uid, name: String(d.name ?? ''), photo: typeof d.photo === 'string' ? d.photo : null };
}
