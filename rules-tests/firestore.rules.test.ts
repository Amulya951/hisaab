/**
 * Security-rules tests. They run against the local Firestore emulator:
 *
 *   npm run test:rules
 *
 * Each test acts as a specific user (verified or not, member or stranger)
 * and checks the server allows or refuses the action.
 */
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
  type RulesTestEnvironment,
} from '@firebase/rules-unit-testing';
import {
  arrayRemove,
  arrayUnion,
  collection,
  deleteDoc,
  deleteField,
  doc,
  getDoc,
  getDocs,
  increment,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
  type Firestore,
} from 'firebase/firestore';

/** What the app stamps on every write; the rules require the server's clock. */
const NOW = () => serverTimestamp();

const GID = 'g1'; // created before running totals existed
const LGID = 'g2'; // has running totals (balances, counts)
const HOST = 'host';
const FRIEND = 'friend'; // already a member
const STRANGER = 'stranger';
const STRANGER2 = 'stranger2';
const PERSONAL = 'personal-token-for-rahul-0001';
const GROUPLINK = 'group-link-token-0000000001';

let env: RulesTestEnvironment;

beforeAll(async () => {
  env = await initializeTestEnvironment({
    projectId: 'demo-hisaab',
    firestore: { rules: readFileSync('firestore.rules', 'utf8'), host: '127.0.0.1', port: Number(process.env.FIRESTORE_EMULATOR_HOST?.split(':')[1] ?? 8085) },
  });
});
afterAll(async () => env?.cleanup());

/** Firestore as a given user. */
const as = (uid: string, verified = true): Firestore =>
  env.authenticatedContext(uid, { email: `${uid}@example.com`, email_verified: verified }).firestore() as unknown as Firestore;

function groupDoc() {
  return {
    name: 'Goa trip',
    hostUid: HOST,
    hostMemberId: 'm-host',
    memberUids: [HOST, FRIEND],
    members: {
      'm-host': { name: 'Host', uid: HOST, removed: false, order: 0 },
      'm-friend': { name: 'Friend', uid: FRIEND, removed: false, order: 1 },
      'm-rahul': { name: 'Rahul', uid: null, removed: false, order: 2 },
      'm-priya': { name: 'Priya', uid: null, removed: false, order: 3 },
    },
    inviteToken: GROUPLINK,
    createdAt: 1,
    updatedAt: 1,
  };
}

/** Same people as groupDoc, with running totals for one ₹900 dinner paid by the host. */
function ledgerGroupDoc() {
  return {
    ...groupDoc(),
    inviteToken: 'ledger-group-token-0000001',
    balances: { 'm-host': 60000, 'm-friend': -30000, 'm-rahul': -30000, 'm-priya': 0 },
    entryCount: 1,
    expenseCount: 1,
    totalSpent: 90000,
  };
}

/** The group-side half of the batch the app sends when it saves expense(…) in the ledger group. */
function dinnerTotals(entryId: string, sign = 1) {
  return {
    'balances.m-host': increment(sign * 60000),
    'balances.m-friend': increment(sign * -30000),
    'balances.m-rahul': increment(sign * -30000),
    entryCount: increment(sign),
    expenseCount: increment(sign),
    totalSpent: increment(sign * 90000),
    lastEntryId: entryId,
    updatedAt: serverTimestamp(),
  };
}

function expense(createdBy: string, extra: Record<string, unknown> = {}) {
  return {
    kind: 'expense',
    groupId: GID,
    description: 'Dinner',
    amount: 90000,
    paidBy: 'm-host',
    splitMode: 'equal',
    shares: { 'm-host': 30000, 'm-friend': 30000, 'm-rahul': 30000 },
    createdAt: NOW(),
    createdBy,
    updatedAt: NOW(),
    updatedBy: createdBy,
    deleted: false,
    rev: 0,
    ...extra,
  };
}

beforeEach(async () => {
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore() as unknown as Firestore;
    await setDoc(doc(db, 'groups', GID), groupDoc());
    await setDoc(doc(db, 'groups', GID, 'entries', 'e-host'), expense(HOST));
    await setDoc(doc(db, 'groups', GID, 'entries', 'e-friend'), expense(FRIEND, { paidBy: 'm-friend' }));
    await setDoc(doc(db, 'invites', PERSONAL), {
      groupId: GID, groupName: 'Goa trip', memberId: 'm-rahul', memberName: 'Rahul', createdBy: HOST, createdAt: 1,
    });
    await setDoc(doc(db, 'invites', GROUPLINK), {
      groupId: GID, groupName: 'Goa trip', memberId: null, memberName: null, createdBy: HOST, createdAt: 1,
    });
    await setDoc(doc(db, 'groups', LGID), ledgerGroupDoc());
    await setDoc(doc(db, 'groups', LGID, 'entries', 'e-host'), expense(HOST, { groupId: LGID }));
  });
});

// ─────────────────────────────────────────────────────────────────────────────
describe('accounts', () => {
  it('an unverified email cannot read or write anything', async () => {
    const db = as(HOST, false); // even the host, before verifying
    await assertFails(getDoc(doc(db, 'groups', GID)));
    await assertFails(setDoc(doc(db, 'users', HOST), { name: 'Host', photo: null, updatedAt: NOW() }));
  });

  it('signed-out visitors get nothing', async () => {
    const db = env.unauthenticatedContext().firestore() as unknown as Firestore;
    await assertFails(getDoc(doc(db, 'groups', GID)));
    await assertFails(getDoc(doc(db, 'invites', PERSONAL)));
  });
});

describe('profiles', () => {
  const photo = 'data:image/jpeg;base64,' + 'A'.repeat(4000);

  it('you can write your own profile, with a small photo', async () => {
    await assertSucceeds(setDoc(doc(as(STRANGER), 'users', STRANGER), { name: 'S', photo, updatedAt: NOW() }));
  });

  it("you cannot write someone else's profile", async () => {
    await assertFails(setDoc(doc(as(STRANGER), 'users', HOST), { name: 'Hacked', photo: null, updatedAt: NOW() }));
  });

  it('photos must be inline images under the size limit', async () => {
    const db = as(STRANGER);
    await assertFails(setDoc(doc(db, 'users', STRANGER), { name: 'S', photo: 'https://evil.example/x.png', updatedAt: NOW() }));
    await assertFails(setDoc(doc(db, 'users', STRANGER), { name: 'S', photo: 'data:image/jpeg;base64,' + 'A'.repeat(200001), updatedAt: NOW() }));
    await assertFails(setDoc(doc(db, 'users', STRANGER), { name: 'S', photo: null, updatedAt: NOW(), isAdmin: true }));
  });

  it('profiles can be read one at a time but never listed', async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(doc(ctx.firestore() as unknown as Firestore, 'users', HOST), { name: 'Host', photo: null, updatedAt: NOW() });
    });
    await assertSucceeds(getDoc(doc(as(FRIEND), 'users', HOST)));
    await assertFails(getDocs(collection(as(FRIEND), 'users')));
  });
});

describe('groups', () => {
  it('members can read their group; strangers cannot', async () => {
    await assertSucceeds(getDoc(doc(as(FRIEND), 'groups', GID)));
    await assertFails(getDoc(doc(as(STRANGER), 'groups', GID)));
  });

  it('"my groups" query works for members', async () => {
    const db = as(FRIEND);
    await assertSucceeds(getDocs(query(collection(db, 'groups'), where('memberUids', 'array-contains', FRIEND))));
  });

  it('you can create a group only with yourself as host and sole account', async () => {
    const db = as(STRANGER);
    const mine = { ...groupDoc(), hostUid: STRANGER, hostMemberId: 'm1', memberUids: [STRANGER],
      members: { m1: { name: 'S', uid: STRANGER, removed: false, order: 0 } }, createdAt: NOW(), updatedAt: NOW() };
    await assertSucceeds(setDoc(doc(db, 'groups', 'new1'), mine));
    await assertFails(setDoc(doc(db, 'groups', 'new2'), { ...mine, memberUids: [STRANGER, HOST] }));
    await assertFails(setDoc(doc(db, 'groups', 'new3'), { ...mine, hostUid: HOST }));
  });

  it('creating a group and its invite in one batch works (what the app does)', async () => {
    const db = as(STRANGER);
    const batch = writeBatch(db);
    batch.set(doc(db, 'groups', 'new1'), { ...groupDoc(), hostUid: STRANGER, hostMemberId: 'm1', memberUids: [STRANGER],
      members: { m1: { name: 'S', uid: STRANGER, removed: false, order: 0 } }, inviteToken: 'new-group-token-000000001',
      createdAt: NOW(), updatedAt: NOW(), balances: {}, entryCount: 0, expenseCount: 0, totalSpent: 0 });
    batch.set(doc(db, 'invites', 'new-group-token-000000001'), {
      groupId: 'new1', groupName: 'Goa trip', memberId: null, memberName: null, createdBy: STRANGER, createdAt: NOW(),
      expiresAt: Timestamp.fromMillis(Date.now() + 30 * 86400_000) });
    await assertSucceeds(batch.commit());
  });

  it('only the host can rename the group or add people', async () => {
    await assertSucceeds(updateDoc(doc(as(HOST), 'groups', GID), { name: 'Goa 2026', updatedAt: NOW() }));
    await assertFails(updateDoc(doc(as(FRIEND), 'groups', GID), { name: 'Hijacked', updatedAt: NOW() }));
    await assertFails(updateDoc(doc(as(FRIEND), 'groups', GID), {
      'members.m-x': { name: 'X', uid: null, removed: false, order: 9 }, updatedAt: NOW() }));
  });

  it('the host can remove access but can never grant it', async () => {
    await assertFails(updateDoc(doc(as(HOST), 'groups', GID), { memberUids: [HOST, FRIEND, STRANGER], updatedAt: NOW() }));
    await assertSucceeds(updateDoc(doc(as(HOST), 'groups', GID), { memberUids: arrayRemove(FRIEND), updatedAt: NOW() }));
    // …and the removed person loses access immediately
    await assertFails(getDoc(doc(as(FRIEND), 'groups', GID)));
    await assertFails(getDoc(doc(as(FRIEND), 'groups', GID, 'entries', 'e-host')));
  });

  it('the host cannot hand the group to someone else or drop themselves', async () => {
    await assertFails(updateDoc(doc(as(HOST), 'groups', GID), { hostUid: FRIEND, updatedAt: NOW() }));
    await assertFails(updateDoc(doc(as(HOST), 'groups', GID), { memberUids: [FRIEND], updatedAt: NOW() }));
  });

  it('only the host can delete the group', async () => {
    await assertFails(deleteDoc(doc(as(FRIEND), 'groups', GID)));
    await assertSucceeds(deleteDoc(doc(as(HOST), 'groups', GID)));
  });
});

describe('invite links', () => {
  /** The update the app sends to claim the "Rahul" spot. */
  const claimRahul = (uid: string, token = PERSONAL) => ({
    memberUids: [HOST, FRIEND, uid],
    'members.m-rahul.uid': uid,
    lastJoinToken: token,
    updatedAt: NOW(),
  });

  it('anyone signed in can open a link (read by token), but invites cannot be listed', async () => {
    await assertSucceeds(getDoc(doc(as(STRANGER), 'invites', PERSONAL)));
    await assertFails(getDocs(collection(as(STRANGER), 'invites')));
  });

  it('only the host can create invite links', async () => {
    const inv = { groupId: GID, groupName: 'Goa trip', memberId: 'm-priya', memberName: 'Priya', createdAt: NOW() };
    await assertSucceeds(setDoc(doc(as(HOST), 'invites', 'personal-token-for-priya-01'), { ...inv, createdBy: HOST }));
    await assertFails(setDoc(doc(as(FRIEND), 'invites', 'personal-token-for-priya-02'), { ...inv, createdBy: FRIEND }));
  });

  it("a personal link claims that person's spot and gives access to the group", async () => {
    const db = as(STRANGER);
    await assertSucceeds(updateDoc(doc(db, 'groups', GID), claimRahul(STRANGER)));
    await assertSucceeds(getDoc(doc(db, 'groups', GID)));
    await assertSucceeds(getDoc(doc(db, 'groups', GID, 'entries', 'e-host')));
  });

  it('a spot can be claimed only once: nobody can take over an account-owned spot', async () => {
    await assertSucceeds(updateDoc(doc(as(STRANGER), 'groups', GID), claimRahul(STRANGER)));
    await assertFails(updateDoc(doc(as(STRANGER2), 'groups', GID), {
      memberUids: [HOST, FRIEND, STRANGER, STRANGER2], 'members.m-rahul.uid': STRANGER2, lastJoinToken: PERSONAL, updatedAt: NOW() }));
  });

  it("Rahul's link cannot be used to claim Priya", async () => {
    await assertFails(updateDoc(doc(as(STRANGER), 'groups', GID), {
      memberUids: [HOST, FRIEND, STRANGER], 'members.m-priya.uid': STRANGER, lastJoinToken: PERSONAL, updatedAt: NOW() }));
  });

  it('you cannot claim a spot without a valid invite for this group', async () => {
    await assertFails(updateDoc(doc(as(STRANGER), 'groups', GID), claimRahul(STRANGER, 'made-up-token-000000000')));
    const { lastJoinToken: _, ...noToken } = claimRahul(STRANGER);
    await assertFails(updateDoc(doc(as(STRANGER), 'groups', GID), noToken));
  });

  it('the group link adds you as a new person, and only as yourself', async () => {
    const db = as(STRANGER);
    await assertFails(updateDoc(doc(db, 'groups', GID), { // can't claim existing spots with it
      memberUids: [HOST, FRIEND, STRANGER], 'members.m-rahul.uid': STRANGER, lastJoinToken: GROUPLINK, updatedAt: NOW() }));
    await assertFails(updateDoc(doc(db, 'groups', GID), { // can't add a spot for someone else
      memberUids: [HOST, FRIEND, STRANGER], 'members.m-new': { name: 'N', uid: STRANGER2, removed: false, order: 9 },
      lastJoinToken: GROUPLINK, lastJoinMemberId: 'm-new', updatedAt: NOW() }));
    await assertFails(updateDoc(doc(db, 'groups', GID), { // naming a different spot than the one added
      memberUids: [HOST, FRIEND, STRANGER], 'members.m-new': { name: 'N', uid: STRANGER, removed: false, order: 9 },
      lastJoinToken: GROUPLINK, lastJoinMemberId: 'm-rahul', updatedAt: NOW() }));
    await assertSucceeds(updateDoc(doc(db, 'groups', GID), {
      memberUids: [HOST, FRIEND, STRANGER], 'members.m-new': { name: 'N', uid: STRANGER, removed: false, order: 9 },
      lastJoinToken: GROUPLINK, lastJoinMemberId: 'm-new', updatedAt: NOW() }));
  });

  it('joining cannot sneak in other changes (e.g. renaming the group)', async () => {
    await assertFails(updateDoc(doc(as(STRANGER), 'groups', GID), { ...claimRahul(STRANGER), name: 'Mine now' }));
  });

  it('an unverified account cannot use an invite', async () => {
    await assertFails(updateDoc(doc(as(STRANGER, false), 'groups', GID), claimRahul(STRANGER)));
  });

  it('existing members cannot "join" again to grab another spot', async () => {
    await assertFails(updateDoc(doc(as(FRIEND), 'groups', GID), {
      memberUids: [HOST, FRIEND, FRIEND], 'members.m-rahul.uid': FRIEND, lastJoinToken: PERSONAL, updatedAt: NOW() }));
  });
});

describe('expenses', () => {
  it('members can add expenses as themselves', async () => {
    await assertSucceeds(setDoc(doc(as(FRIEND), 'groups', GID, 'entries', 'n1'), expense(FRIEND)));
  });

  it('you cannot add an expense pretending someone else added it', async () => {
    await assertFails(setDoc(doc(as(FRIEND), 'groups', GID, 'entries', 'n1'), expense(HOST)));
  });

  it('strangers cannot add or read expenses', async () => {
    await assertFails(setDoc(doc(as(STRANGER), 'groups', GID, 'entries', 'n1'), expense(STRANGER)));
    await assertFails(getDoc(doc(as(STRANGER), 'groups', GID, 'entries', 'e-host')));
  });

  it('rejects malformed money and unknown people', async () => {
    const db = as(FRIEND);
    const add = (extra: Record<string, unknown>) => setDoc(doc(db, 'groups', GID, 'entries', 'bad'), expense(FRIEND, extra));
    await assertFails(add({ amount: 12.5 })); // not integer paise
    await assertFails(add({ amount: -100 }));
    await assertFails(add({ amount: '100' }));
    await assertFails(add({ paidBy: 'm-ghost' }));
    await assertFails(add({ shares: { 'm-ghost': 90000 } }));
    await assertFails(add({ deleted: true }));
    await assertFails(add({ isAdmin: true }));
  });

  it('you can edit and remove your own expense', async () => {
    const db = as(FRIEND);
    const ref = doc(db, 'groups', GID, 'entries', 'e-friend');
    await assertSucceeds(updateDoc(ref, { description: 'Dinner (fixed)', updatedAt: NOW(), updatedBy: FRIEND, rev: 1 }));
    await assertSucceeds(updateDoc(ref, { deleted: true, deletedBy: FRIEND, deletedAt: NOW(), updatedAt: NOW(), updatedBy: FRIEND, rev: 2 }));
  });

  it("members cannot edit or remove someone else's expense", async () => {
    const ref = doc(as(FRIEND), 'groups', GID, 'entries', 'e-host');
    await assertFails(updateDoc(ref, { amount: 1, updatedAt: NOW(), updatedBy: FRIEND }));
    await assertFails(updateDoc(ref, { deleted: true, deletedBy: FRIEND, deletedAt: NOW(), updatedAt: NOW(), updatedBy: FRIEND }));
  });

  it("the host can remove anyone's expense", async () => {
    const ref = doc(as(HOST), 'groups', GID, 'entries', 'e-friend');
    await assertSucceeds(updateDoc(ref, { deleted: true, deletedBy: HOST, deletedAt: NOW(), updatedAt: NOW(), updatedBy: HOST }));
  });

  it('nobody can rewrite who added an entry or when', async () => {
    const ref = doc(as(FRIEND), 'groups', GID, 'entries', 'e-friend');
    await assertFails(updateDoc(ref, { createdBy: HOST, updatedAt: NOW(), updatedBy: FRIEND }));
    await assertFails(updateDoc(ref, { createdAt: 5, updatedAt: NOW(), updatedBy: FRIEND }));
  });

  it('permanent deletion is host-only', async () => {
    await assertFails(deleteDoc(doc(as(FRIEND), 'groups', GID, 'entries', 'e-friend')));
    await assertSucceeds(deleteDoc(doc(as(HOST), 'groups', GID, 'entries', 'e-friend')));
  });

  it('payments (settlements) follow the same rules', async () => {
    const pay = { kind: 'settlement', groupId: GID, from: 'm-friend', to: 'm-host', amount: 30000,
      createdAt: NOW(), createdBy: FRIEND, updatedAt: NOW(), updatedBy: FRIEND, deleted: false, rev: 0 };
    await assertSucceeds(setDoc(doc(as(FRIEND), 'groups', GID, 'entries', 'p1'), pay));
    await assertFails(setDoc(doc(as(FRIEND), 'groups', GID, 'entries', 'p2'), { ...pay, to: 'm-friend' }));
  });
});

describe('running totals (balances on the group)', () => {
  const totals = (db: Firestore) => doc(db, 'groups', LGID);

  it('a member saves an expense and its balance changes together, in one batch', async () => {
    const db = as(FRIEND);
    const batch = writeBatch(db);
    batch.set(doc(db, 'groups', LGID, 'entries', 'n1'), expense(FRIEND, { groupId: LGID }));
    batch.update(totals(db), dinnerTotals('n1'));
    await assertSucceeds(batch.commit());
    const after = (await getDoc(totals(db))).data()!;
    expect(after.balances).toEqual({ 'm-host': 120000, 'm-friend': -60000, 'm-rahul': -60000, 'm-priya': 0 });
    expect(after).toMatchObject({ entryCount: 2, expenseCount: 1 + 1, totalSpent: 180000 });
  });

  it('the running-totals path cannot change anything else about the group', async () => {
    const db = as(FRIEND);
    await assertFails(updateDoc(totals(db), { entryCount: 5, name: 'Mine now' }));
    await assertFails(updateDoc(totals(db), { entryCount: 5, 'members.m-friend.removed': true }));
    await assertFails(updateDoc(totals(db), { entryCount: 5, memberUids: [HOST, FRIEND, STRANGER] }));
  });

  it('strangers cannot touch running totals', async () => {
    await assertFails(updateDoc(totals(as(STRANGER)), { entryCount: 2 }));
  });

  it('only people in the group can have a balance, and counts are whole numbers', async () => {
    const db = as(FRIEND);
    await assertFails(updateDoc(totals(db), { 'balances.m-ghost': 0 }));
    await assertFails(updateDoc(totals(db), { entryCount: -1 }));
    await assertFails(updateDoc(totals(db), { totalSpent: 1.5 }));
  });

  it('a group keeps its running totals once it has them', async () => {
    await assertFails(updateDoc(totals(as(HOST)), { balances: deleteField() }));
  });

  it("removing a person with nothing owed also removes their (zero) balance", async () => {
    const db = as(HOST);
    await assertFails(updateDoc(totals(db), { 'members.m-priya': deleteField(), updatedAt: NOW() }));
    await assertSucceeds(updateDoc(totals(db), { 'members.m-priya': deleteField(), 'balances.m-priya': deleteField(), updatedAt: NOW() }));
  });

  it('an older group can be given its running totals once (the one-time upgrade)', async () => {
    await assertSucceeds(updateDoc(doc(as(FRIEND), 'groups', GID), {
      // its two ₹900 dinners: one paid by the host, one by the friend, split three ways
      balances: { 'm-host': 30000, 'm-friend': 30000, 'm-rahul': -60000, 'm-priya': 0 },
      entryCount: 2, expenseCount: 2, totalSpent: 180000, updatedAt: serverTimestamp(),
    }));
  });
});


// ─── Phase 2: hardening ──────────────────────────────────────────────────────

/** Saves an expense in the ledger group the way the app does: entry + exact totals, one batch. */
function saveWithTotals(db: Firestore, id: string, entry: Record<string, unknown>, totals: Record<string, unknown>) {
  const batch = writeBatch(db);
  batch.set(doc(db, 'groups', LGID, 'entries', id), entry);
  batch.update(doc(db, 'groups', LGID), { ...totals, lastEntryId: id, updatedAt: NOW() });
  return batch.commit();
}

describe('expense shares must add up exactly', () => {
  const add = (shares: Record<string, unknown>, amount = 90000) =>
    setDoc(doc(as(FRIEND), 'groups', GID, 'entries', 'bad'), expense(FRIEND, { amount, shares }));

  it('rejects shares that do not add up to the amount', async () => {
    await assertFails(add({ 'm-host': 30000, 'm-friend': 30000, 'm-rahul': 29999 }));
    await assertFails(add({ 'm-host': 30000, 'm-friend': 30000, 'm-rahul': 30001 }));
    await assertSucceeds(add({ 'm-host': 30000, 'm-friend': 30000, 'm-rahul': 30000 }));
  });

  it('every share is a whole, positive number of paise', async () => {
    await assertFails(add({ 'm-host': 90000, 'm-friend': 0 }));
    await assertFails(add({ 'm-host': 90001, 'm-friend': -1 }));
    await assertFails(add({ 'm-host': 45000.5, 'm-friend': 44999.5 }));
    await assertFails(add({ 'm-host': '90000' }));
  });

  it('an edit that changes the money is checked again', async () => {
    const ref = doc(as(FRIEND), 'groups', GID, 'entries', 'e-friend');
    await assertFails(updateDoc(ref, { amount: 100000, updatedAt: NOW(), updatedBy: FRIEND, rev: 1 }));
    await assertSucceeds(updateDoc(ref, {
      amount: 100000, shares: { 'm-host': 50000, 'm-friend': 50000 }, updatedAt: NOW(), updatedBy: FRIEND, rev: 1 }));
  });

  it('an older entry with a zero share can still be renamed and removed', async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(doc(ctx.firestore() as unknown as Firestore, 'groups', GID, 'entries', 'old'),
        expense(FRIEND, { amount: 2, shares: { 'm-host': 1, 'm-friend': 1, 'm-rahul': 0 }, createdAt: 50, updatedAt: 50 }));
    });
    const ref = doc(as(FRIEND), 'groups', GID, 'entries', 'old');
    await assertSucceeds(updateDoc(ref, { description: 'Gum', updatedAt: NOW(), updatedBy: FRIEND }));
    await assertSucceeds(updateDoc(ref, { deleted: true, deletedBy: FRIEND, deletedAt: NOW(), updatedAt: NOW(), updatedBy: FRIEND }));
  });

  it('a 50-way split in a 50-person group fits the rules engine (bounded helpers)', async () => {
    const ids = Array.from({ length: 50 }, (_, i) => `m${i}`);
    const members = Object.fromEntries(ids.map((id, i) => [id, { name: id, uid: i === 0 ? HOST : null, removed: false, order: i }]));
    await env.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(doc(ctx.firestore() as unknown as Firestore, 'groups', 'g50'), {
        ...groupDoc(), hostMemberId: 'm0', memberUids: [HOST], members, inviteToken: 'fifty-person-group-token-1',
        balances: Object.fromEntries(ids.map((id) => [id, 0])), entryCount: 0, expenseCount: 0, totalSpent: 0,
      });
    });
    const db = as(HOST);
    const shares = Object.fromEntries(ids.map((id) => [id, 1000]));
    const save = (id: string, s: Record<string, number>) => {
      const batch = writeBatch(db);
      batch.set(doc(db, 'groups', 'g50', 'entries', id), expense(HOST, { groupId: 'g50', paidBy: 'm0', amount: 50000, shares: s }));
      batch.update(doc(db, 'groups', 'g50'), {
        ...Object.fromEntries(ids.map((id) => [`balances.${id}`, increment(id === 'm0' ? 49000 : -1000)])),
        entryCount: increment(1), expenseCount: increment(1), totalSpent: increment(50000), lastEntryId: id, updatedAt: NOW(),
      });
      return batch.commit();
    };
    await assertFails(save('x1', { ...shares, m49: 999 }));
    await assertSucceeds(save('x2', shares));

    // ...and so does editing it: every share doubles, so do the balance changes.
    const edit = writeBatch(db);
    edit.update(doc(db, 'groups', 'g50', 'entries', 'x2'), {
      amount: 100000, shares: Object.fromEntries(ids.map((id) => [id, 2000])), updatedAt: NOW(), updatedBy: HOST, rev: 1 });
    edit.update(doc(db, 'groups', 'g50'), {
      ...Object.fromEntries(ids.map((id) => [`balances.${id}`, increment(id === 'm0' ? 49000 : -1000)])),
      totalSpent: increment(50000), lastEntryId: 'x2', updatedAt: NOW(),
    });
    await assertSucceeds(edit.commit());
  });
});

describe('running totals are balanced and tied to entries', () => {
  it('rejects a batch whose balance changes do not add up to zero', async () => {
    await assertFails(saveWithTotals(as(FRIEND), 'n1', expense(FRIEND, { groupId: LGID }), {
      'balances.m-host': increment(60000), 'balances.m-friend': increment(-30000), 'balances.m-rahul': increment(-29999),
      entryCount: increment(1), expenseCount: increment(1), totalSpent: increment(90000),
    }));
  });

  it('rejects fractional balances even when they add up to zero', async () => {
    await assertFails(saveWithTotals(as(FRIEND), 'n1', expense(FRIEND, { groupId: LGID }), {
      'balances.m-host': increment(0.5), 'balances.m-friend': increment(-0.5),
      entryCount: increment(1), expenseCount: increment(1), totalSpent: increment(90000),
    }));
  });

  it('a member cannot slip a change to the people in the group into a totals update', async () => {
    const db = as(FRIEND);
    await assertFails(saveWithTotals(db, 'n1', expense(FRIEND, { groupId: LGID }), {
      ...dinnerTotals('n1'), 'members.m-friend.name': 'Boss' }));
    await assertFails(saveWithTotals(db, 'n1', expense(FRIEND, { groupId: LGID }), {
      ...dinnerTotals('n1'), memberUids: [HOST] }));
    await assertFails(saveWithTotals(db, 'n1', expense(FRIEND, { groupId: LGID }), {
      ...dinnerTotals('n1'), hostUid: FRIEND }));
    await assertFails(saveWithTotals(db, 'n1', expense(FRIEND, { groupId: LGID }), {
      ...dinnerTotals('n1'), name: 'Renamed' }));
    await assertSucceeds(saveWithTotals(db, 'n1', expense(FRIEND, { groupId: LGID }), dinnerTotals('n1')));
  });

  it('totals cannot change without the entry that moves them', async () => {
    const db = as(FRIEND);
    // zero-sum, but no entry is written in this request
    await assertFails(updateDoc(doc(db, 'groups', LGID), {
      'balances.m-host': increment(-60000), 'balances.m-friend': increment(30000), 'balances.m-rahul': increment(30000),
      lastEntryId: 'e-host', updatedAt: NOW() }));
  });

  it('an entry cannot be saved without its totals (what an older app version would send)', async () => {
    await assertFails(setDoc(doc(as(FRIEND), 'groups', LGID, 'entries', 'n1'), expense(FRIEND, { groupId: LGID })));
  });

  it('the host manages people, not money', async () => {
    await assertFails(updateDoc(doc(as(HOST), 'groups', LGID), {
      'balances.m-host': 0, 'balances.m-friend': 0, 'balances.m-rahul': 0, updatedAt: NOW() }));
    await assertFails(updateDoc(doc(as(HOST), 'groups', LGID), { entryCount: 0, updatedAt: NOW() }));
  });

  it('two edits built on the same version: the second is refused, so it cannot be applied twice', async () => {
    const edit = (db: Firestore) => {
      const batch = writeBatch(db);
      batch.update(doc(db, 'groups', LGID, 'entries', 'e-host'), { deleted: true, deletedAt: NOW(), deletedBy: HOST,
        updatedAt: NOW(), updatedBy: HOST, rev: 1 });
      batch.update(doc(db, 'groups', LGID), dinnerTotals('e-host', -1));
      return batch.commit();
    };
    await assertSucceeds(edit(as(HOST)));
    await assertFails(edit(as(HOST))); // the same removal again (a double tap, or a second phone)
    const after = (await getDoc(doc(as(HOST), 'groups', LGID))).data()!;
    expect(after.balances).toEqual({ 'm-host': 0, 'm-friend': 0, 'm-rahul': 0, 'm-priya': 0 });
    expect(after.entryCount).toBe(0);
  });
});

describe('server time', () => {
  it("new entries carry the server's time, not the phone's", async () => {
    const t = Date.now();
    await assertFails(saveWithTotals(as(FRIEND), 'n1', expense(FRIEND, { groupId: LGID, createdAt: t, updatedAt: t }), dinnerTotals('n1')));
    await assertFails(saveWithTotals(as(FRIEND), 'n2',
      expense(FRIEND, { groupId: LGID, createdAt: Timestamp.fromMillis(t - 3_600_000), updatedAt: NOW() }), dinnerTotals('n2')));
  });

  it("older groups still accept older app versions' own clock, within 5 minutes", async () => {
    const add = (id: string, t: number) => {
      // what an older app version sends: its own clock, and no `rev`
      const { rev: _rev, ...older } = expense(FRIEND, { createdAt: t, updatedAt: t });
      return setDoc(doc(as(FRIEND), 'groups', GID, 'entries', id), older);
    };
    await assertSucceeds(add('ok', Date.now() - 60_000));
    await assertFails(add('skewed', Date.now() - 10 * 60_000));
    await assertFails(add('future', Date.now() + 10 * 60_000));
  });

  it('moving v1 data: only the host may upload past dates, and only into a group without totals yet', async () => {
    const old = (by: string, gid = GID) => expense(by, { groupId: gid, createdAt: 1_600_000_000_000, updatedAt: NOW(), rev: 0 });
    await assertSucceeds(setDoc(doc(as(HOST), 'groups', GID, 'entries', 'v1'), old(HOST)));
    await assertFails(setDoc(doc(as(FRIEND), 'groups', GID, 'entries', 'v1b'), old(FRIEND)));
    await assertFails(saveWithTotals(as(HOST), 'v1c', old(HOST, LGID), dinnerTotals('v1c')));
  });

  it('group changes are stamped now', async () => {
    await assertFails(updateDoc(doc(as(HOST), 'groups', GID), { name: 'Goa 2026', updatedAt: 1 }));
    await assertFails(updateDoc(doc(as(HOST), 'groups', GID), { name: 'Goa 2026' })); // stale stamp left as is
    await assertFails(updateDoc(doc(as(FRIEND), 'groups', GID), { entryCount: 0, updatedAt: Date.now() }));
  });

  it('profiles are stamped now', async () => {
    await assertFails(setDoc(doc(as(STRANGER), 'users', STRANGER), { name: 'S', photo: null, updatedAt: 1 }));
  });
});

describe('invite links can expire', () => {
  const days = (n: number) => Timestamp.fromMillis(Date.now() + n * 86400_000);
  const expire = (token: string, at: Timestamp) =>
    env.withSecurityRulesDisabled(async (ctx) => {
      await updateDoc(doc(ctx.firestore() as unknown as Firestore, 'invites', token), { expiresAt: at });
    });
  const joinByGroupLink = (uid: string) => updateDoc(doc(as(uid), 'groups', GID), {
    memberUids: [HOST, FRIEND, uid], 'members.m-new': { name: 'N', uid, removed: false, order: 9 },
    lastJoinToken: GROUPLINK, lastJoinMemberId: 'm-new', updatedAt: NOW() });

  it('an expired group link can neither be opened nor used to join', async () => {
    await expire(GROUPLINK, days(-1));
    await assertFails(getDoc(doc(as(STRANGER), 'invites', GROUPLINK)));
    await assertFails(joinByGroupLink(STRANGER));
  });

  it('a link that has not expired yet works', async () => {
    await expire(GROUPLINK, days(29));
    await assertSucceeds(getDoc(doc(as(STRANGER), 'invites', GROUPLINK)));
    await assertSucceeds(joinByGroupLink(STRANGER));
  });

  it('links without an expiry (personal links, older group links) keep working', async () => {
    await assertSucceeds(getDoc(doc(as(STRANGER), 'invites', PERSONAL)));
    await assertSucceeds(joinByGroupLink(STRANGER));
  });

  it('a missing link reads as missing', async () => {
    const snap = await assertSucceeds(getDoc(doc(as(STRANGER), 'invites', 'no-such-token-000000000000')));
    expect(snap.exists()).toBe(false);
  });

  it('new links may last 45 days at most (30 asked for, plus room for a fast phone clock)', async () => {
    const inv = (expiresAt: Timestamp) => ({
      groupId: GID, groupName: 'Goa trip', memberId: null, memberName: null, createdBy: HOST, createdAt: NOW(), expiresAt });
    await assertSucceeds(setDoc(doc(as(HOST), 'invites', 'thirty-day-link-0000000001'), inv(days(30))));
    await assertSucceeds(setDoc(doc(as(HOST), 'invites', 'fast-clock-link-000000001'), inv(days(44))));
    await assertFails(setDoc(doc(as(HOST), 'invites', 'sixty-day-link-0000000001'), inv(days(60))));
    await assertFails(setDoc(doc(as(HOST), 'invites', 'one-year-link-00000000001'), inv(days(365))));
  });
});

describe('leaving a group', () => {
  const TOKEN = 'ledger-group-token-0000001';
  const settled = { 'm-host': 0, 'm-friend': 0, 'm-rahul': 0, 'm-priya': 0 };
  const setBalances = (balances: Record<string, number>) =>
    env.withSecurityRulesDisabled(async (ctx) => {
      await updateDoc(doc(ctx.firestore() as unknown as Firestore, 'groups', LGID), { balances });
    });
  const leaving = (uid: string, mid: string, extra: Record<string, unknown> = {}) => ({
    memberUids: arrayRemove(uid), [`members.${mid}.removed`]: true, [`members.${mid}.leftAt`]: NOW(),
    lastLeaveMemberId: mid, updatedAt: NOW(), ...extra });
  const leave = (uid: string, mid: string, extra: Record<string, unknown> = {}, gid = LGID) =>
    updateDoc(doc(as(uid), 'groups', gid), leaving(uid, mid, extra));
  const groupLink = () =>
    env.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(doc(ctx.firestore() as unknown as Firestore, 'invites', TOKEN), {
        groupId: LGID, groupName: 'Goa trip', memberId: null, memberName: null, createdBy: HOST, createdAt: 1 });
    });
  const comeBack = (uid: string, mid: string, extra: Record<string, unknown> = {}) =>
    updateDoc(doc(as(uid), 'groups', LGID), {
      memberUids: arrayUnion(uid), [`members.${mid}.removed`]: false, [`members.${mid}.leftAt`]: deleteField(),
      lastJoinToken: TOKEN, lastJoinMemberId: mid, updatedAt: NOW(), ...extra });

  it('a settled member can leave, and then loses access', async () => {
    await setBalances(settled);
    await assertSucceeds(leave(FRIEND, 'm-friend'));
    await assertFails(getDoc(doc(as(FRIEND), 'groups', LGID)));
    await assertFails(getDocs(collection(as(FRIEND), 'groups', LGID, 'entries')));
  });

  it('someone who owes money, or is owed it, cannot leave', async () => {
    await assertFails(leave(FRIEND, 'm-friend')); // owes 300
    await setBalances({ ...settled, 'm-friend': 1, 'm-host': -1 });
    await assertFails(leave(FRIEND, 'm-friend')); // is owed 1 paisa
  });

  it('nobody can clear their own balance on the way out', async () => {
    await assertFails(leave(FRIEND, 'm-friend', { 'balances.m-friend': 0, 'balances.m-host': 30000 }));
    await assertFails(leave(FRIEND, 'm-friend', { 'balances.m-friend': deleteField() }));
  });

  it('naming a settled person instead of yourself does not work', async () => {
    await assertFails(leave(FRIEND, 'm-priya')); // Priya is settled, Friend is not
    await assertFails(leave(FRIEND, 'm-friend', { lastLeaveMemberId: 'm-priya' }));
  });

  it('the host cannot leave, and nobody can make someone else leave', async () => {
    await setBalances(settled);
    await assertFails(leave(HOST, 'm-host'));
    await assertFails(updateDoc(doc(as(FRIEND), 'groups', LGID), leaving(HOST, 'm-host')));
    await assertFails(leave(STRANGER, 'm-friend'));
  });

  it('leaving cannot sneak in other changes', async () => {
    await setBalances(settled);
    await assertFails(leave(FRIEND, 'm-friend', { name: 'Mine' }));
    await assertFails(leave(FRIEND, 'm-friend', { 'members.m-friend.name': 'Ghost' }));
    await assertFails(leave(FRIEND, 'm-friend', { 'members.m-rahul.removed': true }));
    await assertFails(leave(FRIEND, 'm-friend', { [`members.m-friend.leftAt`]: 5 }));
    await assertFails(leave(FRIEND, 'm-friend', { memberUids: [] }));
  });

  it('a group without running totals cannot be left until it has them', async () => {
    await assertFails(leave(FRIEND, 'm-friend', {}, GID));
  });

  it('a late expense that includes someone who left is still accepted, so no real cost is lost', async () => {
    await setBalances(settled);
    await assertSucceeds(leave(FRIEND, 'm-friend'));
    const db = as(HOST);
    const batch = writeBatch(db);
    batch.set(doc(db, 'groups', LGID, 'entries', 'late'), expense(HOST, { groupId: LGID }));
    batch.update(doc(db, 'groups', LGID), dinnerTotals('late'));
    await assertSucceeds(batch.commit());
  });

  it('the group link puts someone who left back in their own spot, and only that one', async () => {
    await setBalances(settled);
    await groupLink();
    await assertSucceeds(leave(FRIEND, 'm-friend'));
    await assertFails(comeBack(STRANGER, 'm-friend'));
    await assertFails(comeBack(FRIEND, 'm-rahul'));
    await assertFails(comeBack(FRIEND, 'm-friend', { 'members.m-friend.name': 'Host' }));
    await assertFails(comeBack(FRIEND, 'm-friend', { lastJoinToken: GROUPLINK })); // another group's link
    await assertSucceeds(comeBack(FRIEND, 'm-friend'));
    await assertSucceeds(leave(FRIEND, 'm-friend')); // and can leave again
  });

  it('leaving a 50-person group fits the rules engine', async () => {
    const ids = Array.from({ length: 50 }, (_, i) => `m${i}`);
    const uids = ids.map((id) => `u-${id}`);
    await env.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(doc(ctx.firestore() as unknown as Firestore, 'groups', 'g50'), {
        ...groupDoc(), hostUid: uids[0], hostMemberId: 'm0', memberUids: uids,
        members: Object.fromEntries(ids.map((id, i) => [id, { name: id, uid: uids[i], removed: false, order: i }])),
        balances: Object.fromEntries(ids.map((id, i) => [id, i === 49 ? 0 : i % 2 ? -123456 : i === 48 ? 0 : 123456])),
        entryCount: 1, expenseCount: 1, totalSpent: 1,
      });
    });
    await assertFails(leave(uids[1]!, 'm1', {}, 'g50'));
    await assertSucceeds(leave(uids[49]!, 'm49', {}, 'g50'));
  });

  it('in a full 50-person group, a member who is not the host can still add a 50-way expense', async () => {
    const ids = Array.from({ length: 50 }, (_, i) => `m${i}`);
    const uids = ids.map((id) => `u-${id}`);
    await env.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(doc(ctx.firestore() as unknown as Firestore, 'groups', 'g50'), {
        ...groupDoc(), hostUid: uids[0], hostMemberId: 'm0', memberUids: uids,
        members: Object.fromEntries(ids.map((id, i) => [id, { name: id, uid: uids[i], removed: false, order: i }])),
        balances: Object.fromEntries(ids.map((id) => [id, 0])), entryCount: 0, expenseCount: 0, totalSpent: 0,
        lastEntryId: 'x', lastJoinToken: GROUPLINK, lastJoinMemberId: 'm49', lastLeaveMemberId: 'm48',
      });
    });
    const db = as(uids[49]!);
    const batch = writeBatch(db);
    batch.set(doc(db, 'groups', 'g50', 'entries', 'big'), expense(uids[49]!, {
      groupId: 'g50', paidBy: 'm49', amount: 50000, shares: Object.fromEntries(ids.map((id) => [id, 1000])) }));
    batch.update(doc(db, 'groups', 'g50'), {
      ...Object.fromEntries(ids.map((id) => [`balances.${id}`, increment(id === 'm49' ? 49000 : -1000)])),
      entryCount: increment(1), expenseCount: increment(1), totalSpent: increment(50000), lastEntryId: 'big', updatedAt: NOW() });
    await assertSucceeds(batch.commit());
  });

  it('the note of which spot was mine is private', async () => {
    const note = { memberId: 'm-friend', leftAt: NOW() };
    await assertSucceeds(setDoc(doc(as(FRIEND), 'users', FRIEND, 'left', LGID), note));
    await assertSucceeds(getDoc(doc(as(FRIEND), 'users', FRIEND, 'left', LGID)));
    await assertFails(getDoc(doc(as(HOST), 'users', FRIEND, 'left', LGID)));
    await assertFails(setDoc(doc(as(HOST), 'users', FRIEND, 'left', LGID), note));
    await assertFails(setDoc(doc(as(FRIEND), 'users', FRIEND, 'left', LGID), { ...note, more: 1 }));
  });
});

describe('payments wait to be confirmed', () => {
  // The friend owes the host ₹300 in the ledger group.
  type Change = Record<string, unknown>;
  const pay = (by: string, extra: Change = {}) => ({
    kind: 'settlement', groupId: LGID, from: 'm-friend', to: 'm-host', amount: 30000,
    createdAt: NOW(), createdBy: by, updatedAt: NOW(), updatedBy: by, deleted: false, rev: 0,
    confirmedBy: null, confirmedAt: null, ...extra });
  const totals = (id: string, sign: number, wait: number, extra: Change = {}): Change => ({
    ...(sign ? { 'balances.m-friend': increment(sign * 30000), 'balances.m-host': increment(sign * -30000), entryCount: increment(sign) } : {}),
    ...(wait ? { 'unconfirmed.m-friend': increment(wait) } : {}),
    lastEntryId: id, updatedAt: NOW(), ...extra });
  const save = (uid: string, id: string, entry: Change, group: Change, create = false) => {
    const db = as(uid);
    const batch = writeBatch(db);
    const ref = doc(db, 'groups', LGID, 'entries', id);
    if (create) batch.set(ref, entry);
    else batch.update(ref, entry);
    batch.update(doc(db, 'groups', LGID), group);
    return batch.commit();
  };
  const record = (uid = FRIEND, extra: Change = {}, group: Change = totals('p', 1, 1)) => save(uid, 'p', pay(uid, extra), group, true);
  const yes = (uid: string, extra: Change = {}, group: Change = totals('p', 0, -1)) =>
    save(uid, 'p', { confirmedBy: uid, confirmedAt: NOW(), updatedAt: NOW(), updatedBy: uid, rev: 1, ...extra }, group);
  const no = (uid: string, group: Change = totals('p', -1, -1), rev = 1) =>
    save(uid, 'p', { deleted: true, deletedAt: NOW(), deletedBy: uid, updatedAt: NOW(), updatedBy: uid, rev }, group);
  const leave = () => updateDoc(doc(as(FRIEND), 'groups', LGID), {
    memberUids: arrayRemove(FRIEND), 'members.m-friend.removed': true, 'members.m-friend.leftAt': NOW(),
    lastLeaveMemberId: 'm-friend', updatedAt: NOW() });
  const admin = (change: Change) => env.withSecurityRulesDisabled(async (ctx) => {
    await updateDoc(doc(ctx.firestore() as unknown as Firestore, 'groups', LGID), change);
  });

  it('a payment you record yourself waits, and you cannot leave until it is confirmed', async () => {
    await assertSucceeds(record());
    await assertFails(leave()); // balance is 0, but the payment is only claimed
    await assertSucceeds(yes(HOST));
    await assertSucceeds(leave());
  });

  it('you cannot confirm your own payment, or save it as already confirmed', async () => {
    await assertFails(record(FRIEND, { confirmedBy: FRIEND, confirmedAt: NOW() }, totals('p', 1, 0)));
    await assertFails(record(FRIEND, { confirmedBy: HOST, confirmedAt: NOW() }, totals('p', 1, 0)));
    await assertSucceeds(record());
    await assertFails(yes(FRIEND));
    await assertFails(yes(FRIEND, { confirmedBy: HOST }));
  });

  it('you cannot hide that it waits', async () => {
    await assertFails(record(FRIEND, {}, totals('p', 1, 0))); // not counted
    await assertSucceeds(record());
    // slipping the count down with an unrelated expense
    const db = as(FRIEND);
    const batch = writeBatch(db);
    batch.set(doc(db, 'groups', LGID, 'entries', 'x'), expense(FRIEND, { groupId: LGID }));
    batch.update(doc(db, 'groups', LGID), { ...dinnerTotals('x'), 'unconfirmed.m-friend': increment(-1) });
    await assertFails(batch.commit());
    await assertFails(updateDoc(doc(as(HOST), 'groups', LGID), { unconfirmed: {}, updatedAt: NOW() }));
  });

  it('a payment moves the balances by exactly its amount', async () => {
    await assertFails(record(FRIEND, { amount: 100 }));
    await assertFails(record(FRIEND, {}, totals('p', 1, 1, { 'balances.m-rahul': increment(5), 'balances.m-host': increment(-30005) })));
  });

  it('whoever received it can say it never came: it is removed and the debt is back', async () => {
    await assertSucceeds(record());
    await assertSucceeds(no(HOST));
    const g = (await getDoc(doc(as(HOST), 'groups', LGID))).data()!;
    expect(g.balances['m-friend']).toBe(-30000);
    expect(g.unconfirmed['m-friend']).toBe(0);
    await assertFails(no(HOST, totals('p', -1, 0), 2)); // only once
  });

  it('a receiver who is not the host can confirm or refuse; other members cannot', async () => {
    await admin({ memberUids: [HOST, FRIEND, STRANGER, STRANGER2], 'members.m-rahul.uid': STRANGER, 'members.m-priya.uid': STRANGER2 });
    const toRahul = (id: string) => save(FRIEND, id, pay(FRIEND, { to: 'm-rahul', amount: 100 }), {
      'balances.m-friend': increment(100), 'balances.m-rahul': increment(-100), entryCount: increment(1),
      'unconfirmed.m-friend': increment(1), lastEntryId: id, updatedAt: NOW() }, true);
    await assertSucceeds(toRahul('p'));
    await assertFails(yes(STRANGER2));
    await assertSucceeds(yes(STRANGER));
    await assertSucceeds(toRahul('p2'));
    const refuse = (uid: string) => save(uid, 'p2', { deleted: true, deletedAt: NOW(), deletedBy: uid, updatedAt: NOW(), updatedBy: uid, rev: 1 }, {
      'balances.m-friend': increment(-100), 'balances.m-rahul': increment(100), entryCount: increment(-1),
      'unconfirmed.m-friend': increment(-1), lastEntryId: 'p2', updatedAt: NOW() });
    await assertFails(refuse(STRANGER2));
    await assertSucceeds(refuse(STRANGER));
    // once confirmed, the receiver can't take it back
    await assertFails(save(STRANGER, 'p', { deleted: true, deletedAt: NOW(), deletedBy: STRANGER, updatedAt: NOW(), updatedBy: STRANGER, rev: 2 }, {
      'balances.m-friend': increment(-100), 'balances.m-rahul': increment(100), entryCount: increment(-1), lastEntryId: 'p', updatedAt: NOW() }));
  });

  it('a payment recorded by whoever received it is confirmed from the start', async () => {
    await assertSucceeds(record(HOST, { confirmedBy: HOST, confirmedAt: NOW() }, totals('p', 1, 0)));
    await assertSucceeds(leave());
  });

  it("the host cannot confirm the host's own payment, unless the receiver has no account", async () => {
    const hostPays = (to: string, id: string) => save(HOST, id, pay(HOST, { from: 'm-host', to, amount: 100, confirmedBy: HOST, confirmedAt: NOW() }), {
      'balances.m-host': increment(100), [`balances.${to}`]: increment(-100), entryCount: increment(1), lastEntryId: id, updatedAt: NOW() }, true);
    await assertFails(hostPays('m-friend', 'h1'));
    await assertSucceeds(hostPays('m-rahul', 'h2'));
  });

  it('the amount and the people never change after saving', async () => {
    await assertSucceeds(record());
    await assertFails(yes(HOST, { amount: 1 }));
    await assertFails(save(FRIEND, 'p', { to: 'm-rahul', updatedAt: NOW(), updatedBy: FRIEND, rev: 1 }, totals('p', 0, 0)));
  });

  it('payments from app versions before confirmation still work for now, and can be removed', async () => {
    const { confirmedBy: _b, confirmedAt: _a, ...old } = pay(FRIEND);
    await assertSucceeds(save(FRIEND, 'p', old, totals('p', 1, 0), true));
    await assertSucceeds(no(FRIEND, totals('p', -1, 0)));
  });
});
