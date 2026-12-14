import {
  FieldPath,
  arrayRemove,
  arrayUnion,
  collection,
  deleteField,
  doc,
  getDoc,
  getDocs,
  query,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { fb } from './app';
import { entryToDoc, groupToDoc } from './convert';
import { currentUid, useCloud } from '../store/useCloud';
import { computeBalances, isMemberReferenced } from '../lib/balances';
import { checkExactSplit } from '../lib/split';
import { formatINR } from '../lib/money';
import { buildInviteUrl, newInviteToken } from '../lib/invite';
import { migrateLegacy, type LegacyState } from '../lib/migrate';
import { newId } from '../utils/id';
import { toast } from '../components/ui/Toast';
import type { Entry, Expense, Group, Member, Paise, Settlement, SplitMode } from '../types';

/**
 * Every write to Firestore. Most are "fire and forget": Firestore applies them
 * to the local cache immediately (so the UI updates instantly, even offline)
 * and uploads in the background. If the server refuses one, a toast explains.
 * Actions that need the server's answer (invites, joining) wait for it.
 */

export type Result = { ok: true } | { ok: false; reason: string };

const db = () => fb().db;
const now = () => Date.now();
const groupRef = (gid: string) => doc(db(), 'groups', gid);
const entryRef = (gid: string, eid: string) => doc(db(), 'groups', gid, 'entries', eid);
const inviteRef = (token: string) => doc(db(), 'invites', token);

const clean = (s: string) => s.trim().replace(/\s+/g, ' ');
const sameName = (a: string, b: string) => a.toLocaleLowerCase() === b.toLocaleLowerCase();

export function writeErrorMessage(err: unknown): string {
  const code = (err as { code?: string })?.code;
  if (code === 'permission-denied') return 'Not allowed: you don’t have permission to do that.';
  if (code === 'unavailable' || (err as Error)?.message === 'offline') return 'You’re offline. Try again when connected.';
  if (code === 'not-found') return 'That no longer exists.';
  return 'Couldn’t save. Please try again.';
}

function report(err: unknown) {
  console.error(err);
  toast(writeErrorMessage(err));
}

/** For writes whose result we must know: rejects if the server hasn't confirmed in time. */
function confirmed<T>(p: Promise<T>, ms = 15_000): Promise<T> {
  return Promise.race([p, new Promise<T>((_, reject) => setTimeout(() => reject(new Error('offline')), ms))]);
}

/** My display name, used when I create or join a group. */
function myName(): string {
  const { user, profiles } = useCloud.getState();
  return (user && profiles[user.uid]?.name) || user?.displayName || user?.email?.split('@')[0] || 'Me';
}

/** updateDoc with a list of alternating field/value pairs. */
function updateFields(gid: string, pairs: unknown[]) {
  const [field, value, ...rest] = pairs;
  return updateDoc(groupRef(gid), field as string | FieldPath, value, ...rest);
}

// ─── Groups ──────────────────────────────────────────────────────────────────

/** Creates a group with me as host (+ optional not-joined friends). Returns its id. */
export function createGroup(name: string, friendNames: string[] = []): string {
  const uid = currentUid();
  const t = now();
  const members: Member[] = [{ id: newId(), name: myName(), uid, removed: false, order: 0 }];
  for (const raw of friendNames) {
    const n = clean(raw).slice(0, 30);
    if (n && !members.some((m) => sameName(m.name, n))) members.push({ id: newId(), name: n, uid: null, removed: false, order: members.length });
  }
  const group: Group = {
    id: newId(),
    name: clean(name).slice(0, 60) || 'Untitled group',
    hostUid: uid,
    hostMemberId: members[0]!.id,
    memberUids: [uid],
    members,
    inviteToken: newInviteToken(),
    createdAt: t,
    updatedAt: t,
  };
  const batch = writeBatch(db());
  batch.set(groupRef(group.id), groupToDoc(group));
  batch.set(inviteRef(group.inviteToken), {
    groupId: group.id, groupName: group.name, memberId: null, memberName: null, createdBy: uid, createdAt: t,
  });
  void batch.commit().catch(report);
  return group.id;
}

export function renameGroup(group: Group, name: string) {
  const n = clean(name).slice(0, 60);
  if (!n) return;
  void updateDoc(groupRef(group.id), { name: n, updatedAt: now() }).catch(report);
  // Keep the join screen's group name current (best effort).
  void updateDoc(inviteRef(group.inviteToken), { groupName: n }).catch(() => {});
}

/** Host only: permanently deletes the group, its entries and its invite links. Needs a connection. */
export async function deleteGroup(group: Group): Promise<void> {
  const uid = currentUid();
  const entries = await getDocs(collection(db(), 'groups', group.id, 'entries'));
  const invites = await getDocs(
    query(collection(db(), 'invites'), where('createdBy', '==', uid), where('groupId', '==', group.id)),
  );
  const refs = [...entries.docs.map((d) => d.ref), ...invites.docs.map((d) => d.ref)];
  for (let i = 0; i < refs.length; i += 450) {
    const batch = writeBatch(db());
    refs.slice(i, i + 450).forEach((r) => batch.delete(r));
    await confirmed(batch.commit(), 30_000);
  }
  await confirmed(writeBatch(db()).delete(groupRef(group.id)).commit());
}

// ─── People ──────────────────────────────────────────────────────────────────

/** Host only: adds a not-joined person (or brings back someone removed). */
export function addMember(group: Group, name: string): Result {
  const n = clean(name).slice(0, 30);
  if (!n) return { ok: false, reason: 'Enter a name.' };
  const existing = group.members.find((m) => sameName(m.name, n));
  if (existing && !existing.removed) return { ok: false, reason: `${existing.name} is already in this group.` };

  const t = now();
  const write = existing
    ? // Same spot (same id) comes back, so their old expenses reconnect. They
      // need a fresh personal invite to link an account again.
      updateFields(group.id, [
        new FieldPath('members', existing.id, 'removed'), false,
        new FieldPath('members', existing.id, 'uid'), null,
        'updatedAt', t,
      ])
    : updateFields(group.id, [
        new FieldPath('members', newId()),
        { name: n, uid: null, removed: false, order: Math.max(0, ...group.members.map((m) => m.order)) + 1 },
        'updatedAt', t,
      ]);
  void write.catch(report);
  return { ok: true };
}

/** Host only: renames a not-joined person (joined people use their profile name). */
export function renameMember(group: Group, memberId: string, name: string): Result {
  const n = clean(name).slice(0, 30);
  if (!n) return { ok: false, reason: 'Enter a name.' };
  if (group.members.some((m) => m.id !== memberId && !m.removed && sameName(m.name, n))) {
    return { ok: false, reason: `${n} is already in this group.` };
  }
  void updateFields(group.id, [new FieldPath('members', memberId, 'name'), n, 'updatedAt', now()]).catch(report);
  return { ok: true };
}

/**
 * Host only. Blocked while the person has money outstanding (balances would
 * stop adding up). Removing also takes away their access to the group.
 * People in past expenses are hidden, not deleted, so history still renders.
 */
export function removeMember(group: Group, memberId: string, entries: Entry[]): Result {
  const member = group.members.find((m) => m.id === memberId);
  if (!member) return { ok: false, reason: 'Person not found.' };
  if (memberId === group.hostMemberId) return { ok: false, reason: 'The host can’t be removed.' };

  const balance = computeBalances([memberId], entries)[memberId] ?? 0;
  if (balance !== 0) {
    const what = balance > 0 ? `is owed ${formatINR(balance)}` : `owes ${formatINR(-balance)}`;
    return { ok: false, reason: `${member.name} still ${what}. Settle up first.` };
  }

  const pairs: unknown[] = isMemberReferenced(memberId, entries)
    ? [new FieldPath('members', memberId, 'removed'), true]
    : [new FieldPath('members', memberId), deleteField()];
  if (member.uid) pairs.push('memberUids', arrayRemove(member.uid));
  pairs.push('updatedAt', now());
  void updateFields(group.id, pairs).catch(report);
  return { ok: true };
}

// ─── Expenses & payments ─────────────────────────────────────────────────────

export interface ExpenseInput {
  description: string;
  amount: Paise;
  paidBy: string;
  splitMode: SplitMode;
  shares: Record<string, Paise>;
}

function checkShares(input: ExpenseInput) {
  // The form validates this already; refuse to save data that breaks the
  // "shares add up to the amount" invariant no matter what.
  const check = checkExactSplit(input.amount, input.shares);
  if (!check.ok) throw new Error(`Shares (${check.assigned}) do not add up to amount (${input.amount})`);
}

export function addExpense(group: Group, input: ExpenseInput): void {
  checkShares(input);
  const uid = currentUid();
  const t = now();
  const e: Expense = {
    kind: 'expense',
    id: newId(),
    groupId: group.id,
    ...input,
    description: clean(input.description).slice(0, 80) || 'Untitled expense',
    createdAt: t,
    createdBy: uid,
    updatedAt: t,
    updatedBy: uid,
    deleted: false,
  };
  void setDoc(entryRef(group.id, e.id), entryToDoc(e)).catch(report);
}

/** Only the person who added it, or the host (enforced by the rules too). */
export function updateExpense(group: Group, expense: Expense, input: ExpenseInput): void {
  checkShares(input);
  void updateDoc(entryRef(group.id, expense.id), {
    description: clean(input.description).slice(0, 80) || 'Untitled expense',
    amount: input.amount,
    paidBy: input.paidBy,
    splitMode: input.splitMode,
    shares: input.shares,
    updatedAt: now(),
    updatedBy: currentUid(),
  }).catch(report);
}

export function addSettlement(group: Group, input: { from: string; to: string; amount: Paise }): void {
  if (input.amount <= 0 || input.from === input.to) throw new Error('Invalid settlement');
  const uid = currentUid();
  const t = now();
  const s: Settlement = {
    kind: 'settlement', id: newId(), groupId: group.id, ...input,
    createdAt: t, createdBy: uid, updatedAt: t, updatedBy: uid, deleted: false,
  };
  void setDoc(entryRef(group.id, s.id), entryToDoc(s)).catch(report);
}

/** Soft delete: hidden everywhere and excluded from balances, but kept on record. */
export function removeEntry(group: Group, entry: Entry): void {
  const uid = currentUid();
  const t = now();
  void updateDoc(entryRef(group.id, entry.id), {
    deleted: true, deletedAt: t, deletedBy: uid, updatedAt: t, updatedBy: uid,
  }).catch(report);
}

// ─── Invite links ────────────────────────────────────────────────────────────

/** Link anyone in the group can share; joining adds a new person. */
export const groupInviteUrl = (group: Group) => buildInviteUrl(location.origin, group.inviteToken);

/** Host only: a single-use link that lets one specific not-joined person claim their spot. */
export async function createPersonalInvite(group: Group, member: Member): Promise<string> {
  const token = newInviteToken();
  await confirmed(
    setDoc(inviteRef(token), {
      groupId: group.id, groupName: group.name, memberId: member.id, memberName: member.name,
      createdBy: currentUid(), createdAt: now(),
    }),
  );
  return buildInviteUrl(location.origin, token);
}

/** Host only: makes the old group link stop working and returns a new one. */
export async function resetGroupInvite(group: Group): Promise<string> {
  const token = newInviteToken();
  const batch = writeBatch(db());
  batch.set(inviteRef(token), {
    groupId: group.id, groupName: group.name, memberId: null, memberName: null, createdBy: currentUid(), createdAt: now(),
  });
  batch.update(groupRef(group.id), { inviteToken: token, updatedAt: now() });
  batch.delete(inviteRef(group.inviteToken));
  await confirmed(batch.commit());
  return buildInviteUrl(location.origin, token);
}

export interface InvitePreview {
  token: string;
  groupId: string;
  groupName: string;
  memberId: string | null;
  memberName: string | null;
}

/** Reads an invite by its token, or null if it doesn't exist (anymore). */
export async function previewInvite(token: string): Promise<InvitePreview | null> {
  const snap = await getDoc(inviteRef(token));
  if (!snap.exists()) return null;
  const d = snap.data();
  return { token, groupId: d.groupId, groupName: d.groupName, memberId: d.memberId ?? null, memberName: d.memberName ?? null };
}

/**
 * Joins the group. Personal link: attaches my account to that person's spot
 * (their whole history becomes mine). Group link: adds me as a new person.
 * The rules check the token, so this only works with a real invite.
 */
export async function joinWithInvite(inv: InvitePreview): Promise<void> {
  const uid = currentUid();
  const t = now();
  if (inv.memberId) {
    await confirmed(
      updateFields(inv.groupId, [
        'memberUids', arrayUnion(uid),
        new FieldPath('members', inv.memberId, 'uid'), uid,
        'lastJoinToken', inv.token,
        'updatedAt', t,
      ]),
    );
  } else {
    const mid = newId();
    await confirmed(
      updateFields(inv.groupId, [
        'memberUids', arrayUnion(uid),
        new FieldPath('members', mid), { name: myName().slice(0, 30), uid, removed: false, order: t },
        'lastJoinToken', inv.token,
        'lastJoinMemberId', mid,
        'updatedAt', t,
      ]),
    );
  }
}

// ─── Profile ─────────────────────────────────────────────────────────────────

/** Updates my own name/photo (the rules only allow writing your own profile). */
export function saveProfile(profile: { name: string; photo: string | null }): void {
  const name = clean(profile.name).slice(0, 40);
  if (!name) return;
  void setDoc(doc(db(), 'users', currentUid()), { name, photo: profile.photo, updatedAt: now() }).catch(report);
}

// ─── Moving v1 (this-device) data into the account ──────────────────────────

/** Uploads v1 groups with me as host. Skips any group already uploaded. Returns how many were moved. */
export async function migrateLocalData(legacy: LegacyState): Promise<number> {
  const uid = currentUid();
  const { groups, entries } = migrateLegacy(legacy, { uid, name: myName(), newToken: newInviteToken });
  let moved = 0;
  for (const g of groups) {
    // Already uploaded (e.g. from this device earlier)? Don't touch it.
    const existing = await getDoc(groupRef(g.id)).catch(() => null);
    if (existing?.exists()) continue;

    const batch = writeBatch(db());
    batch.set(groupRef(g.id), groupToDoc(g));
    batch.set(inviteRef(g.inviteToken), {
      groupId: g.id, groupName: g.name, memberId: null, memberName: null, createdBy: uid, createdAt: now(),
    });
    await confirmed(batch.commit(), 30_000);

    // Entries after the group exists (the rules check membership).
    const mine = entries.filter((e) => e.groupId === g.id);
    for (let i = 0; i < mine.length; i += 400) {
      const b = writeBatch(db());
      mine.slice(i, i + 400).forEach((e) => b.set(entryRef(g.id, e.id), entryToDoc(e)));
      await confirmed(b.commit(), 30_000);
    }
    moved++;
  }
  return moved;
}
