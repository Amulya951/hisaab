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
  updateDoc,
  where,
  writeBatch,
  type Firestore,
} from 'firebase/firestore';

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
    firestore: { rules: readFileSync('firestore.rules', 'utf8'), host: '127.0.0.1', port: 8085 },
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
    createdAt: 100,
    createdBy,
    updatedAt: 100,
    updatedBy: createdBy,
    deleted: false,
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
    await assertFails(setDoc(doc(db, 'users', HOST), { name: 'Host', photo: null, updatedAt: 1 }));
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
    await assertSucceeds(setDoc(doc(as(STRANGER), 'users', STRANGER), { name: 'S', photo, updatedAt: 1 }));
  });

  it("you cannot write someone else's profile", async () => {
    await assertFails(setDoc(doc(as(STRANGER), 'users', HOST), { name: 'Hacked', photo: null, updatedAt: 1 }));
  });

  it('photos must be inline images under the size limit', async () => {
    const db = as(STRANGER);
    await assertFails(setDoc(doc(db, 'users', STRANGER), { name: 'S', photo: 'https://evil.example/x.png', updatedAt: 1 }));
    await assertFails(setDoc(doc(db, 'users', STRANGER), { name: 'S', photo: 'data:image/jpeg;base64,' + 'A'.repeat(200001), updatedAt: 1 }));
    await assertFails(setDoc(doc(db, 'users', STRANGER), { name: 'S', photo: null, updatedAt: 1, isAdmin: true }));
  });

  it('profiles can be read one at a time but never listed', async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(doc(ctx.firestore() as unknown as Firestore, 'users', HOST), { name: 'Host', photo: null, updatedAt: 1 });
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
      members: { m1: { name: 'S', uid: STRANGER, removed: false, order: 0 } } };
    await assertSucceeds(setDoc(doc(db, 'groups', 'new1'), mine));
    await assertFails(setDoc(doc(db, 'groups', 'new2'), { ...mine, memberUids: [STRANGER, HOST] }));
    await assertFails(setDoc(doc(db, 'groups', 'new3'), { ...mine, hostUid: HOST }));
  });

  it('creating a group and its invite in one batch works (what the app does)', async () => {
    const db = as(STRANGER);
    const batch = writeBatch(db);
    batch.set(doc(db, 'groups', 'new1'), { ...groupDoc(), hostUid: STRANGER, hostMemberId: 'm1', memberUids: [STRANGER],
      members: { m1: { name: 'S', uid: STRANGER, removed: false, order: 0 } }, inviteToken: 'new-group-token-000000001' });
    batch.set(doc(db, 'invites', 'new-group-token-000000001'), {
      groupId: 'new1', groupName: 'Goa trip', memberId: null, memberName: null, createdBy: STRANGER, createdAt: 1 });
    await assertSucceeds(batch.commit());
  });

  it('only the host can rename the group or add people', async () => {
    await assertSucceeds(updateDoc(doc(as(HOST), 'groups', GID), { name: 'Goa 2026' }));
    await assertFails(updateDoc(doc(as(FRIEND), 'groups', GID), { name: 'Hijacked' }));
    await assertFails(updateDoc(doc(as(FRIEND), 'groups', GID), {
      'members.m-x': { name: 'X', uid: null, removed: false, order: 9 } }));
  });

  it('the host can remove access but can never grant it', async () => {
    await assertFails(updateDoc(doc(as(HOST), 'groups', GID), { memberUids: [HOST, FRIEND, STRANGER] }));
    await assertSucceeds(updateDoc(doc(as(HOST), 'groups', GID), { memberUids: arrayRemove(FRIEND) }));
    // …and the removed person loses access immediately
    await assertFails(getDoc(doc(as(FRIEND), 'groups', GID)));
    await assertFails(getDoc(doc(as(FRIEND), 'groups', GID, 'entries', 'e-host')));
  });

  it('the host cannot hand the group to someone else or drop themselves', async () => {
    await assertFails(updateDoc(doc(as(HOST), 'groups', GID), { hostUid: FRIEND }));
    await assertFails(updateDoc(doc(as(HOST), 'groups', GID), { memberUids: [FRIEND] }));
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
    updatedAt: 2,
  });

  it('anyone signed in can open a link (read by token), but invites cannot be listed', async () => {
    await assertSucceeds(getDoc(doc(as(STRANGER), 'invites', PERSONAL)));
    await assertFails(getDocs(collection(as(STRANGER), 'invites')));
  });

  it('only the host can create invite links', async () => {
    const inv = { groupId: GID, groupName: 'Goa trip', memberId: 'm-priya', memberName: 'Priya', createdAt: 1 };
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
      memberUids: [HOST, FRIEND, STRANGER, STRANGER2], 'members.m-rahul.uid': STRANGER2, lastJoinToken: PERSONAL, updatedAt: 3 }));
  });

  it("Rahul's link cannot be used to claim Priya", async () => {
    await assertFails(updateDoc(doc(as(STRANGER), 'groups', GID), {
      memberUids: [HOST, FRIEND, STRANGER], 'members.m-priya.uid': STRANGER, lastJoinToken: PERSONAL, updatedAt: 2 }));
  });

  it('you cannot claim a spot without a valid invite for this group', async () => {
    await assertFails(updateDoc(doc(as(STRANGER), 'groups', GID), claimRahul(STRANGER, 'made-up-token-000000000')));
    const { lastJoinToken: _, ...noToken } = claimRahul(STRANGER);
    await assertFails(updateDoc(doc(as(STRANGER), 'groups', GID), noToken));
  });

  it('the group link adds you as a new person, and only as yourself', async () => {
    const db = as(STRANGER);
    await assertFails(updateDoc(doc(db, 'groups', GID), { // can't claim existing spots with it
      memberUids: [HOST, FRIEND, STRANGER], 'members.m-rahul.uid': STRANGER, lastJoinToken: GROUPLINK, updatedAt: 2 }));
    await assertFails(updateDoc(doc(db, 'groups', GID), { // can't add a spot for someone else
      memberUids: [HOST, FRIEND, STRANGER], 'members.m-new': { name: 'N', uid: STRANGER2, removed: false, order: 9 },
      lastJoinToken: GROUPLINK, lastJoinMemberId: 'm-new', updatedAt: 2 }));
    await assertFails(updateDoc(doc(db, 'groups', GID), { // naming a different spot than the one added
      memberUids: [HOST, FRIEND, STRANGER], 'members.m-new': { name: 'N', uid: STRANGER, removed: false, order: 9 },
      lastJoinToken: GROUPLINK, lastJoinMemberId: 'm-rahul', updatedAt: 2 }));
    await assertSucceeds(updateDoc(doc(db, 'groups', GID), {
      memberUids: [HOST, FRIEND, STRANGER], 'members.m-new': { name: 'N', uid: STRANGER, removed: false, order: 9 },
      lastJoinToken: GROUPLINK, lastJoinMemberId: 'm-new', updatedAt: 2 }));
  });

  it('joining cannot sneak in other changes (e.g. renaming the group)', async () => {
    await assertFails(updateDoc(doc(as(STRANGER), 'groups', GID), { ...claimRahul(STRANGER), name: 'Mine now' }));
  });

  it('an unverified account cannot use an invite', async () => {
    await assertFails(updateDoc(doc(as(STRANGER, false), 'groups', GID), claimRahul(STRANGER)));
  });

  it('existing members cannot "join" again to grab another spot', async () => {
    await assertFails(updateDoc(doc(as(FRIEND), 'groups', GID), {
      memberUids: [HOST, FRIEND, FRIEND], 'members.m-rahul.uid': FRIEND, lastJoinToken: PERSONAL, updatedAt: 2 }));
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
    await assertSucceeds(updateDoc(ref, { description: 'Dinner (fixed)', updatedAt: 200, updatedBy: FRIEND }));
    await assertSucceeds(updateDoc(ref, { deleted: true, deletedBy: FRIEND, deletedAt: 300, updatedAt: 300, updatedBy: FRIEND }));
  });

  it("members cannot edit or remove someone else's expense", async () => {
    const ref = doc(as(FRIEND), 'groups', GID, 'entries', 'e-host');
    await assertFails(updateDoc(ref, { amount: 1, updatedAt: 200, updatedBy: FRIEND }));
    await assertFails(updateDoc(ref, { deleted: true, deletedBy: FRIEND, deletedAt: 300, updatedAt: 300, updatedBy: FRIEND }));
  });

  it("the host can remove anyone's expense", async () => {
    const ref = doc(as(HOST), 'groups', GID, 'entries', 'e-friend');
    await assertSucceeds(updateDoc(ref, { deleted: true, deletedBy: HOST, deletedAt: 300, updatedAt: 300, updatedBy: HOST }));
  });

  it('nobody can rewrite who added an entry or when', async () => {
    const ref = doc(as(FRIEND), 'groups', GID, 'entries', 'e-friend');
    await assertFails(updateDoc(ref, { createdBy: HOST, updatedAt: 200, updatedBy: FRIEND }));
    await assertFails(updateDoc(ref, { createdAt: 5, updatedAt: 200, updatedBy: FRIEND }));
  });

  it('permanent deletion is host-only', async () => {
    await assertFails(deleteDoc(doc(as(FRIEND), 'groups', GID, 'entries', 'e-friend')));
    await assertSucceeds(deleteDoc(doc(as(HOST), 'groups', GID, 'entries', 'e-friend')));
  });

  it('payments (settlements) follow the same rules', async () => {
    const pay = { kind: 'settlement', groupId: GID, from: 'm-friend', to: 'm-host', amount: 30000,
      createdAt: 1, createdBy: FRIEND, updatedAt: 1, updatedBy: FRIEND, deleted: false };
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
    await assertFails(updateDoc(totals(db), { 'members.m-priya': deleteField() }));
    await assertSucceeds(updateDoc(totals(db), { 'members.m-priya': deleteField(), 'balances.m-priya': deleteField() }));
  });

  it('an older group can be given its running totals once (the one-time upgrade)', async () => {
    await assertSucceeds(updateDoc(doc(as(FRIEND), 'groups', GID), {
      // its two ₹900 dinners: one paid by the host, one by the friend, split three ways
      balances: { 'm-host': 30000, 'm-friend': 30000, 'm-rahul': -60000, 'm-priya': 0 },
      entryCount: 2, expenseCount: 2, totalSpent: 180000, updatedAt: serverTimestamp(),
    }));
  });
});

