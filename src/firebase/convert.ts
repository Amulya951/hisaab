import type { DocumentData } from 'firebase/firestore';
import type { Entry, Group, Member, Profile } from '../types';

/**
 * Firestore document ⇄ app type conversion.
 *
 * Groups store members as a map (memberId → member) because the security
 * rules need to look people up by id; the app wants a sorted array.
 */

export type MemberDoc = Omit<Member, 'id'>;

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
      ...(m.upiId ? { upiId: m.upiId } : {}),
    }))
    .sort((a, b) => a.order - b.order || a.id.localeCompare(b.id));
  return {
    id,
    name: String(d.name ?? ''),
    hostUid: String(d.hostUid ?? ''),
    hostMemberId: String(d.hostMemberId ?? ''),
    memberUids: Array.isArray(d.memberUids) ? d.memberUids : [],
    members,
    inviteToken: String(d.inviteToken ?? ''),
    createdAt: Number(d.createdAt ?? 0),
    updatedAt: Number(d.updatedAt ?? 0),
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
  };
}

export function docToEntry(id: string, d: DocumentData): Entry {
  return { ...(d as Omit<Entry, 'id'>), id } as Entry;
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
