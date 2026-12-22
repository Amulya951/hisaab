import {
  FieldPath,
  arrayRemove,
  arrayUnion,
  collection,
  deleteField,
  doc,
  getDoc,
  getDocs,
  getDocsFromServer,
  increment,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  waitForPendingWrites,
  where,
  writeBatch,
  type DocumentData,
} from 'firebase/firestore';
import { fb } from './app';
import { docToEntry, docToGroup, entryToDoc, groupToDoc } from './convert';
import { currentUid, useCloud } from '../store/useCloud';
import { isMemberReferenced } from '../lib/balances';
import { canConfirm, waitingDelta } from '../lib/payments';
import { ledgerDelta, summarizeLedger, type Ledger } from '../lib/ledger';
import { checkExactSplit, withoutZeroShares } from '../lib/split';
import { formatINR } from '../lib/money';
import { buildInviteUrl, newInviteToken } from '../lib/invite';
import { migrateLegacy, type LegacyState } from '../lib/migrate';
import { newId } from '../utils/id';
import { toast } from '../components/ui/Toast';
import { WriteLimitError, guardWrite } from './guard';
import { writeErrorMessage } from '../lib/errors';

export { writeErrorMessage };
import type { Entry, Expense, Group, Member, Paise, Settlement, SplitMode } from '../types';

/**
 * Every write to Firestore. Most are "fire and forget": Firestore applies them
 * to the local cache immediately (so the UI updates instantly, even offline)
 * and uploads in the background. If the server refuses one, a toast explains.
 * Actions that need the server's answer (invites, joining) wait for it.
 *
 * Actions started by people go through guard.ts: the same change is never
 * sent twice, and a tab sending too many changes too fast gets a
 * WriteLimitError (thrown before anything is sent; see tryWrite).
 *
 * Times are stamped by the server (serverTimestamp()), so a phone with a
 * wrong clock can't misdate anything; the app reads them back as
 * milliseconds (convert.ts).
 */

export type Result = { ok: true } | { ok: false; reason: string };

const db = () => fb().db;
const now = () => Date.now();
const serverNow = () => serverTimestamp();
/** Group links stop working after 30 days (the rules allow up to 45, for phones whose clock runs fast). */
export const GROUP_LINK_DAYS = 30;
const groupLinkExpiry = () => Timestamp.fromMillis(now() + GROUP_LINK_DAYS * 86_400_000);
const groupRef = (gid: string) => doc(db(), 'groups', gid);
const entryRef = (gid: string, eid: string) => doc(db(), 'groups', gid, 'entries', eid);
/** Private note: which spot was mine in a group I left (so I can get it back). */
const leftRef = (uid: string, gid: string) => doc(db(), 'users', uid, 'left', gid);
const inviteRef = (token: string) => doc(db(), 'invites', token);

const clean = (s: string) => s.trim().replace(/\s+/g, ' ');
const sameName = (a: string, b: string) => a.toLocaleLowerCase() === b.toLocaleLowerCase();

function report(err: unknown, about?: 'entry') {
  // Sending too fast is expected behaviour, not a fault: the toast is enough.
  if (!(err instanceof WriteLimitError)) console.error(err);
  toast(writeErrorMessage(err, about));
}

/**
 * Runs a write action from a button or form. If it can't be sent (too many
 * changes too fast), shows why and returns null, so the form can stay open
 * with what was typed. Otherwise returns the action's own result.
 */
export function tryWrite<T>(action: () => T): T | null {
  try {
    return action();
  } catch (err) {
    report(err);
    return null;
  }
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

/**
 * Creates a group with me as host (+ optional not-joined friends). Returns its
 * id, or null if this draft was already sent (a double tap). The draft id
 * becomes the group's id.
 */
export function createGroup(name: string, friendNames: string[] = [], draftId = newId()): string | null {
  const uid = currentUid();
  const t = now();
  const members: Member[] = [{ id: newId(), name: myName(), uid, removed: false, order: 0 }];
  for (const raw of friendNames) {
    const n = clean(raw).slice(0, 30);
    if (n && !members.some((m) => sameName(m.name, n))) members.push({ id: newId(), name: n, uid: null, removed: false, order: members.length });
  }
  const group: Group = {
    id: draftId,
    name: clean(name).slice(0, 60) || 'Untitled group',
    hostUid: uid,
    hostMemberId: members[0]!.id,
    memberUids: [uid],
    members,
    inviteToken: newInviteToken(),
    createdAt: t,
    updatedAt: t,
    // Running totals from the start (lib/ledger.ts): nobody owes anything yet.
    balances: {},
    entryCount: 0,
    expenseCount: 0,
    totalSpent: 0,
  };
  const sent = guardWrite(`group:${group.id}`, () => {
    const batch = writeBatch(db());
    batch.set(groupRef(group.id), { ...groupToDoc(group), createdAt: serverNow(), updatedAt: serverNow() });
    batch.set(inviteRef(group.inviteToken), groupInviteDoc(group));
    return batch.commit();
  });
  if (!sent) return null;
  sent.catch(report);
  return group.id;
}

/** The invite document behind a group's shareable link. */
function groupInviteDoc(group: Pick<Group, 'id' | 'name'>): DocumentData {
  return {
    groupId: group.id, groupName: group.name, memberId: null, memberName: null,
    createdBy: currentUid(), createdAt: serverNow(), expiresAt: groupLinkExpiry(),
  };
}

export function renameGroup(group: Group, name: string) {
  const n = clean(name).slice(0, 60);
  if (!n) return;
  guardWrite(null, () => updateDoc(groupRef(group.id), { name: n, updatedAt: serverNow() }))?.catch(report);
  // Keep the join screen's group name current (best effort).
  void updateDoc(inviteRef(group.inviteToken), { groupName: n }).catch(() => {});
}

/** Host only: permanently deletes the group, its entries and its invite links. Needs a connection. */
export async function deleteGroup(group: Group): Promise<void> {
  await guardWrite(`delete:${group.id}`, () => deleteGroupNow(group));
}

async function deleteGroupNow(group: Group): Promise<void> {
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

  // Keyed by the group's version: adding the same name twice to the same
  // version of the group (a double tap) adds one person.
  const key = `member:${group.id}:${n.toLocaleLowerCase()}:${group.updatedAt}`;
  const sent = guardWrite(key, () =>
    existing
      ? // Same spot (same id) comes back, so their old expenses reconnect. They
        // need a fresh personal invite to link an account again.
        updateFields(group.id, [
          new FieldPath('members', existing.id, 'removed'), false,
          new FieldPath('members', existing.id, 'uid'), null,
          new FieldPath('members', existing.id, 'leftAt'), deleteField(),
          'updatedAt', serverNow(),
        ])
      : updateFields(group.id, [
          new FieldPath('members', newId()),
          { name: n, uid: null, removed: false, order: Math.max(0, ...group.members.map((m) => m.order)) + 1 },
          'updatedAt', serverNow(),
        ]),
  );
  sent?.catch(report);
  return { ok: true };
}

/** Host only: renames a not-joined person (joined people use their profile name). */
export function renameMember(group: Group, memberId: string, name: string): Result {
  const n = clean(name).slice(0, 30);
  if (!n) return { ok: false, reason: 'Enter a name.' };
  if (group.members.some((m) => m.id !== memberId && !m.removed && sameName(m.name, n))) {
    return { ok: false, reason: `${n} is already in this group.` };
  }
  guardWrite(null, () =>
    updateFields(group.id, [new FieldPath('members', memberId, 'name'), n, 'updatedAt', serverNow()]),
  )?.catch(report);
  return { ok: true };
}

/** What removeMember needs to know about the group's money and history. */
export interface RemoveContext {
  /** Current balances (the group's running totals, or added up from its history). */
  balances: Record<string, Paise>;
  /** The history loaded on this device (including removed entries). */
  entries: Entry[];
  /** True when `entries` is the group's whole history, not just its newest page. */
  complete: boolean;
}

/**
 * Host only. Blocked while the person has money outstanding (balances would
 * stop adding up). Removing also takes away their access to the group.
 * People in past expenses are hidden, not deleted, so history still renders;
 * when only part of the history is loaded we can't be sure they aren't in an
 * older entry, so they are hidden then too.
 */
export function removeMember(group: Group, memberId: string, ctx: RemoveContext): Result {
  const member = group.members.find((m) => m.id === memberId);
  if (!member) return { ok: false, reason: 'Person not found.' };
  if (memberId === group.hostMemberId) return { ok: false, reason: 'The host can’t be removed.' };

  const balance = ctx.balances[memberId] ?? 0;
  if (balance !== 0) {
    const what = balance > 0 ? `is owed ${formatINR(balance)}` : `owes ${formatINR(-balance)}`;
    return { ok: false, reason: `${member.name} still ${what}. Settle up first.` };
  }

  const hide = !ctx.complete || isMemberReferenced(memberId, ctx.entries);
  const pairs: unknown[] = hide
    ? [new FieldPath('members', memberId, 'removed'), true]
    : [
        new FieldPath('members', memberId),
        deleteField(),
        // Their (zero) balance goes too: the rules only allow balances for people in the group.
        ...(group.balances !== undefined ? [new FieldPath('balances', memberId), deleteField()] : []),
      ];
  if (member.uid) pairs.push('memberUids', arrayRemove(member.uid));
  pairs.push('updatedAt', serverNow());
  guardWrite(`unmember:${group.id}:${memberId}:${group.updatedAt}`, () => updateFields(group.id, pairs))?.catch(report);
  return { ok: true };
}

/**
 * Groups just left. For a moment this device's copy can still list one, so
 * sync.ts hides it until the server's list no longer has it.
 */
export const justLeft = new Set<string>();

export type LeaveResult =
  | { kind: 'left' }
  /** The server's balance isn't zero (an expense arrived since the screen was drawn). */
  | { kind: 'unsettled'; balance: Paise }
  /** A payment of mine is waiting to be confirmed. */
  | { kind: 'unconfirmed' };

/**
 * Leaves a group (not for the host). The person must neither owe nor be owed
 * anything, checked on the server's copy and again by the rules.
 *
 * In a transaction, not an ordinary write: those are queued while offline and
 * sent later, and nobody should drop out of a group hours after they tapped
 * the button. A transaction either happens now or fails. Changes still on
 * their way from this device go first, so they count.
 *
 * The spot stays in the group, hidden, so past expenses keep the name; a
 * private note remembers which one it was, for coming back (joinWithInvite).
 */
export async function leaveGroup(gid: string): Promise<LeaveResult> {
  if (!navigator.onLine) throw new Error('offline');
  const uid = currentUid();
  const result = await confirmed(
    guardWrite(null, async () => {
      await confirmed(waitForPendingWrites(db()), 10_000);
      return runTransaction(db(), async (tx): Promise<LeaveResult> => {
        const snap = await tx.get(groupRef(gid));
        if (!snap.exists()) throw Object.assign(new Error('Group not found'), { code: 'not-found' });
        const group = docToGroup(gid, snap.data());
        const mine = group.members.find((m) => m.uid === uid && !m.removed);
        if (!mine) throw Object.assign(new Error('Not in this group'), { code: 'not-found' });
        const balance = group.balances?.[mine.id] ?? 0;
        if (balance !== 0) return { kind: 'unsettled', balance };
        if (group.unconfirmed?.[mine.id]) return { kind: 'unconfirmed' };
        tx.update(
          groupRef(gid),
          new FieldPath('members', mine.id, 'removed'), true,
          new FieldPath('members', mine.id, 'leftAt'), serverNow(),
          'memberUids', arrayRemove(uid),
          'lastLeaveMemberId', mine.id,
          'updatedAt', serverNow(),
        );
        tx.set(leftRef(uid, gid), { memberId: mine.id, leftAt: serverNow() });
        return { kind: 'left' };
      });
    })!,
    25_000,
  );
  if (result.kind === 'left') {
    justLeft.add(gid);
    useCloud.setState((s) => ({ groups: s.groups.filter((g) => g.id !== gid) }));
  }
  return result;
}

// ─── Expenses & payments ─────────────────────────────────────────────────────

export interface ExpenseInput {
  description: string;
  amount: Paise;
  paidBy: string;
  splitMode: SplitMode;
  shares: Record<string, Paise>;
}

function checkShares(input: ExpenseInput): Record<string, Paise> {
  // The form validates this already; refuse to save data that breaks the
  // "shares add up to the amount" invariant no matter what. People with a
  // zero share (e.g. ₹0.02 split three ways) aren't part of the expense.
  const shares = withoutZeroShares(input.shares);
  const check = checkExactSplit(input.amount, shares);
  if (!check.ok) throw new Error(`Shares (${check.assigned}) do not add up to amount (${input.amount})`);
  return shares;
}

/** The version of an entry a change builds on: rules count edits in `rev`. */
const versionOf = (e: Entry) => `${e.rev ?? 0}:${e.updatedAt ?? e.createdAt}`;

/** Write keys (guard.ts): the same draft, or the same edit of the same version, is sent once. */
export const writeKeys = {
  newEntry: (draftId: string) => `entry:${draftId}`,
  editEntry: (e: Entry) => `entry:${e.id}@${versionOf(e)}`,
  confirmPayment: (e: Entry) => `entry:${e.id}@${versionOf(e)}:confirm`,
  removeEntry: (e: Entry) => `entry:${e.id}@${versionOf(e)}:remove`,
  newGroup: (draftId: string) => `group:${draftId}`,
};

type EntryChange =
  | { op: 'create'; entry: Entry }
  | { op: 'update'; before: Entry; after: Entry; patch: DocumentData };

/**
 * Saves a change to one expense/payment together with the exact change it
 * makes to the group's running totals, in ONE atomic batch: both land or
 * neither does. The totals move by increment(), so two people adding expenses
 * at the same moment both count, and it works offline (the batch is queued
 * and uploaded later, still as one).
 *
 * `lastEntryId` tells the security rules which entry the change belongs to,
 * and the entry's `rev` (edit counter) must be exactly one more than the
 * saved one, so an edit built on an outdated copy is refused rather than
 * applied twice.
 *
 * Groups created before running totals existed get only `updatedAt` and
 * `lastEntryId`, and no `rev`; their totals are filled in once from the full
 * history (backfillLedger). If that has happened on the server meanwhile, the
 * rules refuse the change (it would leave the totals behind), and it is sent
 * again once, with totals.
 */
function commitEntry(group: Group, change: EntryChange, key: string): boolean {
  const sent = guardWrite(key, () => sendEntry(group, change));
  if (!sent) return false;
  sent.catch((err) => {
    const fresh = useCloud.getState().groups.find((g) => g.id === group.id);
    const refused = (err as { code?: string })?.code === 'permission-denied';
    if (refused && group.balances === undefined && fresh?.balances !== undefined) {
      sendEntry(fresh, change).catch((e) => report(e, 'entry'));
    } else {
      report(err, 'entry');
    }
  });
  return true;
}

function sendEntry(group: Group, change: EntryChange): Promise<void> {
  const ledger = group.balances !== undefined;
  const after = change.op === 'create' ? change.entry : change.after;
  const batch = writeBatch(db());
  if (change.op === 'create') {
    // Without running totals nothing can count waiting payments, so an older group's
    // payment is saved as before, until the group is upgraded (when it's next opened).
    const { confirmedBy, confirmedAt: _at, ...rest } = entryToDoc(after);
    batch.set(entryRef(group.id, after.id), {
      ...rest,
      ...(ledger && confirmedBy !== undefined
        ? { confirmedBy, confirmedAt: confirmedBy === null ? null : serverNow() }
        : {}),
      createdAt: serverNow(),
      updatedAt: serverNow(),
      ...(ledger ? { rev: 0 } : {}),
    });
  } else {
    batch.update(entryRef(group.id, after.id), {
      ...change.patch,
      updatedAt: serverNow(),
      ...(ledger ? { rev: (change.before.rev ?? 0) + 1 } : {}),
    });
  }
  const pairs: unknown[] = ['updatedAt', serverNow(), 'lastEntryId', after.id];
  if (ledger) {
    const d = ledgerDelta(change.op === 'create' ? null : change.before, after);
    for (const [mid, v] of Object.entries(d.balances)) pairs.push(new FieldPath('balances', mid), increment(v));
    if (d.entryCount) pairs.push('entryCount', increment(d.entryCount));
    if (d.expenseCount) pairs.push('expenseCount', increment(d.expenseCount));
    if (d.totalSpent) pairs.push('totalSpent', increment(d.totalSpent));
    const waiting = waitingDelta(change.op === 'create' ? null : change.before, after);
    if (waiting) pairs.push(new FieldPath('unconfirmed', waiting.from), increment(waiting.by));
  }
  const [field, value, ...rest] = pairs;
  batch.update(groupRef(group.id), field as string | FieldPath, value, ...rest);
  return batch.commit();
}

/**
 * Adds an expense. `draftId` (one per opening of the form) becomes its id, so
 * submitting the same form twice adds it once. Returns false for such a
 * repeat; throws WriteLimitError when sending too fast.
 */
export function addExpense(group: Group, input: ExpenseInput, draftId = newId()): boolean {
  const shares = checkShares(input);
  const uid = currentUid();
  const t = now();
  const e: Expense = {
    kind: 'expense',
    id: draftId,
    groupId: group.id,
    ...input,
    shares,
    description: clean(input.description).slice(0, 80) || 'Untitled expense',
    createdAt: t,
    createdBy: uid,
    updatedAt: t,
    updatedBy: uid,
    deleted: false,
  };
  return commitEntry(group, { op: 'create', entry: e }, writeKeys.newEntry(draftId));
}

/** Only the person who added it, or the host (enforced by the rules too). */
export function updateExpense(group: Group, expense: Expense, input: ExpenseInput): boolean {
  const shares = checkShares(input);
  const patch = {
    description: clean(input.description).slice(0, 80) || 'Untitled expense',
    amount: input.amount,
    paidBy: input.paidBy,
    splitMode: input.splitMode,
    shares,
    updatedBy: currentUid(),
  };
  return commitEntry(
    group,
    { op: 'update', before: expense, after: { ...expense, ...patch }, patch },
    writeKeys.editEntry(expense),
  );
}

export function addSettlement(group: Group, input: { from: string; to: string; amount: Paise }, draftId = newId()): boolean {
  if (!Number.isSafeInteger(input.amount) || input.amount <= 0 || input.from === input.to) {
    throw new Error('Invalid settlement');
  }
  const uid = currentUid();
  const t = now();
  const s: Settlement = {
    kind: 'settlement', id: draftId, groupId: group.id, ...input,
    createdAt: t, createdBy: uid, updatedAt: t, updatedBy: uid, deleted: false,
    // Waits for whoever received it, unless the person recording it can vouch for it.
    confirmedBy: canConfirm(group, input, uid) ? uid : null,
  };
  return commitEntry(group, { op: 'create', entry: s }, writeKeys.newEntry(draftId));
}

/** "Yes, I got it": the payment stops waiting. (Refusing it is removeEntry.) */
export function confirmPayment(group: Group, payment: Settlement): boolean {
  const uid = currentUid();
  return commitEntry(
    group,
    {
      op: 'update',
      before: payment,
      after: { ...payment, confirmedBy: uid },
      patch: { confirmedBy: uid, confirmedAt: serverNow(), updatedBy: uid },
    },
    writeKeys.confirmPayment(payment),
  );
}

/** Soft delete: hidden everywhere and excluded from balances, but kept on record. */
export function removeEntry(group: Group, entry: Entry): boolean {
  if (entry.deleted) return false;
  const uid = currentUid();
  const after = { ...entry, deleted: true, deletedAt: now(), deletedBy: uid, updatedBy: uid } as Entry;
  const patch = { deleted: true, deletedAt: serverNow(), deletedBy: uid, updatedBy: uid };
  return commitEntry(group, { op: 'update', before: entry, after, patch }, writeKeys.removeEntry(entry));
}

// ─── Running totals for older groups ─────────────────────────────────────────

/**
 * The totals for a complete history, keyed only by people in the group. A
 * person who has left with a zero balance is simply dropped; anyone else
 * missing from the group means the history can't be summed safely (null).
 */
export function ledgerForGroup(group: Pick<Group, 'members'>, entries: readonly Entry[]): Ledger | null {
  const ids = new Set(group.members.map((m) => m.id));
  const ledger = summarizeLedger([...ids], entries);
  for (const [id, v] of Object.entries(ledger.balances)) {
    if (ids.has(id)) continue;
    if (v !== 0) return null;
    delete ledger.balances[id];
  }
  return ledger;
}

const backfillTried = new Set<string>();

/**
 * One-time upgrade of a group created before running totals existed: adds up
 * its whole history once and stores the totals on the group, so from then on
 * opening it costs one read. Runs silently in the background, once per group
 * per session, and only online.
 *
 * In a transaction: the group is read first, then the history straight from
 * the server, and the write only lands if the group hasn't changed meanwhile
 * (every expense saved by this version of the app touches the group), so an
 * expense added at the same moment can't be missed. If someone else upgraded
 * it first, nothing is written.
 */
export async function backfillLedger(gid: string): Promise<void> {
  if (backfillTried.has(gid)) return;
  backfillTried.add(gid);
  try {
    await runTransaction(db(), async (tx) => {
      const snap = await tx.get(groupRef(gid));
      if (!snap.exists() || snap.data().balances !== undefined) return;
      const group = docToGroup(gid, snap.data());
      const history = await getDocsFromServer(collection(db(), 'groups', gid, 'entries'));
      const ledger = ledgerForGroup(group, history.docs.map((d) => docToEntry(d.id, d.data())));
      if (!ledger) throw new Error('History names people who are no longer in the group');
      tx.update(groupRef(gid), { ...ledger, updatedAt: serverNow() } satisfies DocumentData);
    });
  } catch (err) {
    // Not fatal: the group keeps working from its full history and tries again next time.
    console.warn('Could not set up running balances for group', gid, err);
  }
}

/**
 * Every group with all its expenses and payments (not removed ones), for the
 * JSON backup. Only the open group's history is kept on the device, so the
 * others are read once here (from the offline copy when there's no network).
 */
export async function exportAllData(): Promise<{ groups: Group[]; entries: Entry[] }> {
  const { groups } = useCloud.getState();
  const lists = await Promise.all(
    groups.map((g) =>
      getDocs(collection(db(), 'groups', g.id, 'entries')).then((snap) =>
        snap.docs.map((d) => docToEntry(d.id, d.data({ serverTimestamps: 'estimate' }))),
      ),
    ),
  );
  const entries = lists.flat().filter((e) => !e.deleted);
  entries.sort((a, b) => a.createdAt - b.createdAt);
  return { groups, entries };
}

// ─── Invite links ────────────────────────────────────────────────────────────

/** Link anyone in the group can share; joining adds a new person. */
export const groupInviteUrl = (group: Group) => buildInviteUrl(location.origin, group.inviteToken);

/**
 * Host only: a single-use link that lets one specific not-joined person claim
 * their spot. It has no expiry: it works until it's used or the person is
 * given a new one.
 */
export async function createPersonalInvite(group: Group, member: Member): Promise<string> {
  const token = newInviteToken();
  await confirmed(
    guardWrite(null, () =>
      setDoc(inviteRef(token), {
        groupId: group.id, groupName: group.name, memberId: member.id, memberName: member.name,
        createdBy: currentUid(), createdAt: serverNow(),
      }),
    )!,
  );
  return buildInviteUrl(location.origin, token);
}

/** Host only: makes the old group link stop working and returns a new one (valid for 30 days). */
export async function resetGroupInvite(group: Group): Promise<string> {
  const token = newInviteToken();
  await confirmed(
    guardWrite(null, () => {
      const batch = writeBatch(db());
      batch.set(inviteRef(token), groupInviteDoc(group));
      batch.update(groupRef(group.id), { inviteToken: token, updatedAt: serverNow() });
      batch.delete(inviteRef(group.inviteToken));
      return batch.commit();
    })!,
  );
  return buildInviteUrl(location.origin, token);
}

/** Whether a group link still works, and until when (null: no expiry, e.g. links made before expiry existed). */
export type LinkStatus = { kind: 'active'; expiresAt: number | null } | { kind: 'expired' } | { kind: 'missing' };

/** Checks a group's link (by its token). The rules refuse to read an expired link, which is how expiry shows up here. */
export async function groupLinkStatus(token: string): Promise<LinkStatus> {
  try {
    const snap = await getDoc(inviteRef(token));
    if (!snap.exists()) return { kind: 'missing' };
    const at = snap.data().expiresAt;
    return { kind: 'active', expiresAt: at instanceof Timestamp ? at.toMillis() : null };
  } catch (err) {
    if ((err as { code?: string })?.code === 'permission-denied') return { kind: 'expired' };
    throw err;
  }
}

export interface InvitePreview {
  token: string;
  groupId: string;
  groupName: string;
  memberId: string | null;
  memberName: string | null;
}

/**
 * Reads an invite by its token: null if it doesn't exist (anymore), 'expired'
 * if it has expired (the rules then refuse to read it).
 */
export async function previewInvite(token: string): Promise<InvitePreview | 'expired' | null> {
  let snap;
  try {
    snap = await getDoc(inviteRef(token));
  } catch (err) {
    if ((err as { code?: string })?.code === 'permission-denied') return 'expired';
    throw err;
  }
  if (!snap.exists()) return null;
  const d = snap.data();
  return { token, groupId: d.groupId, groupName: d.groupName, memberId: d.memberId ?? null, memberName: d.memberName ?? null };
}

/**
 * Joins the group. Personal link: attaches my account to that person's spot
 * (their whole history becomes mine). Group link: adds me as a new person,
 * or, if I left this group before, puts me back in my old spot.
 * The rules check the token, so this only works with a real invite.
 */
export async function joinWithInvite(inv: InvitePreview): Promise<void> {
  const uid = currentUid();
  const t = now();
  justLeft.delete(inv.groupId);
  const old = inv.memberId
    ? null
    : await getDoc(leftRef(uid, inv.groupId)).then(
        (d) => (d.data()?.memberId as string | undefined) ?? null,
        () => null, // can't tell: join as a new person
      );
  const access = ['memberUids', arrayUnion(uid), 'lastJoinToken', inv.token, 'updatedAt', serverNow()];
  const claim = (mid: string) => updateFields(inv.groupId, [...access, new FieldPath('members', mid, 'uid'), uid]);
  const goBack = (mid: string) =>
    updateFields(inv.groupId, [
      ...access,
      new FieldPath('members', mid, 'removed'), false,
      new FieldPath('members', mid, 'leftAt'), deleteField(),
      'lastJoinMemberId', mid,
    ]);
  const addNew = () => {
    const mid = newId();
    return updateFields(inv.groupId, [
      ...access,
      new FieldPath('members', mid), { name: myName().slice(0, 30), uid, removed: false, order: t },
      'lastJoinMemberId', mid,
    ]);
  };
  // No duplicate key: the same link may be used again after leaving. (A double
  // tap can't join twice: the rules refuse someone who is already in.)
  const sent = guardWrite(null, async () => {
    if (inv.memberId) return claim(inv.memberId);
    if (!old) return addNew();
    try {
      await goBack(old);
    } catch (err) {
      // The spot isn't mine anymore (e.g. the host gave it to someone else).
      if ((err as { code?: string })?.code !== 'permission-denied') throw err;
      await addNew();
    }
  });
  if (sent) await confirmed(sent);
}

// ─── Profile ─────────────────────────────────────────────────────────────────

/** Updates my own name/photo (the rules only allow writing your own profile). */
export function saveProfile(profile: { name: string; photo: string | null }): void {
  const name = clean(profile.name).slice(0, 40);
  if (!name) return;
  guardWrite(null, () =>
    setDoc(doc(db(), 'users', currentUid()), { name, photo: profile.photo, updatedAt: serverNow() }),
  )?.catch(report);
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

    // The group is new to the server, so it's stamped now (its v1 date isn't kept).
    const batch = writeBatch(db());
    batch.set(groupRef(g.id), { ...groupToDoc(g), createdAt: serverNow(), updatedAt: serverNow() });
    batch.set(inviteRef(g.inviteToken), groupInviteDoc(g));
    await confirmed(batch.commit(), 30_000);

    // Entries after the group exists (the rules check membership). They keep
    // their v1 dates, which the rules allow only for the host, and only before
    // the group has running totals.
    const mine = entries.filter((e) => e.groupId === g.id);
    for (let i = 0; i < mine.length; i += 400) {
      const b = writeBatch(db());
      mine.slice(i, i + 400).forEach((e) => b.set(entryRef(g.id, e.id), entryToDoc(e)));
      await confirmed(b.commit(), 30_000);
    }
    // Then its running totals, from exactly the history just uploaded (no reads).
    // If this fails, the group fills them in itself the first time it's opened.
    const ledger = ledgerForGroup(g, mine);
    if (ledger) await updateDoc(groupRef(g.id), { ...ledger, updatedAt: serverNow() }).catch(() => {});
    moved++;
  }
  return moved;
}
