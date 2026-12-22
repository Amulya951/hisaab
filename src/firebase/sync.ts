import { onIdTokenChanged, type User } from 'firebase/auth';
import {
  collection,
  doc,
  limit as limitTo,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  where,
  type Unsubscribe,
} from 'firebase/firestore';
import { appCheckReady, fb, isConfigured } from './app';
import { docToEntry, docToGroup, docToProfile } from './convert';
import { backfillLedger, justLeft } from './actions';
import { activeGroupOf, emptyData, newHistoryPaging, useCloud } from '../store/useCloud';
import { hasWaiting } from '../lib/payments';
import { usePrefs } from '../store/usePrefs';
import type { Entry, Group, Settlement } from '../types';

/**
 * Keeps store/useCloud.ts in sync with Firestore for the signed-in account:
 *
 *   auth state ─┬─ my profile               users/{uid}
 *               ├─ my groups                groups where memberUids contains uid
 *               │                           (1 read per group; each carries its running balances)
 *               └─ the OPEN group only ─┬─ its newest entries   groups/{gid}/entries, 50 at a time
 *                                       └─ group-mates' profiles users/{uid} (names + photos)
 *
 * Groups that aren't open cost nothing after their one document: switching
 * away stops their entry and profile listeners. Listeners fire instantly for
 * this device's own writes (even offline) and within a second or two for
 * other people's.
 */

let activeUid: string | null = null;
const base: Unsubscribe[] = [];
const profileSubs = new Map<string, Unsubscribe>();
/** The one entries listener: which group, and how many entries (null = all of them). */
let entriesSub: { gid: string; limit: number | null; unsub: Unsubscribe } | null = null;

/** The open group's payments waiting to be confirmed; followed only while it has any. */
let waitingSub: { gid: string; unsub: Unsubscribe } | null = null;

function stopWaiting() {
  if (!waitingSub) return;
  waitingSub.unsub();
  waitingSub = null;
  useCloud.setState({ waiting: { groupId: null, list: [] } });
}

function syncWaiting(group: Group | undefined) {
  if (!group || !hasWaiting(group)) return stopWaiting();
  if (waitingSub?.gid === group.id) return;
  stopWaiting();
  const gid = group.id;
  const unsub = onSnapshot(
    query(collection(fb().db, 'groups', gid, 'entries'), where('confirmedBy', '==', null), where('deleted', '==', false)),
    (snap) => {
      const list = snap.docs.map((d) => docToEntry(d.id, d.data({ serverTimestamps: 'estimate' })) as Settlement);
      useCloud.setState({ waiting: { groupId: gid, list: list.sort(newestFirst) } });
    },
    () => waitingSub?.gid === gid && stopWaiting(), // e.g. no longer in the group
  );
  waitingSub = { gid, unsub };
}

function stopEntries() {
  entriesSub?.unsub();
  entriesSub = null;
}

function stopData() {
  base.splice(0).forEach((u) => u());
  stopEntries();
  stopWaiting();
  profileSubs.forEach((u) => u());
  profileSubs.clear();
  activeUid = null;
}

function watchProfile(uid: string, createIfMissing?: User) {
  if (profileSubs.has(uid)) return;
  const { db } = fb();
  const unsub = onSnapshot(
    doc(db, 'users', uid),
    (snap) => {
      const profile = docToProfile(uid, snap.data());
      if (profile) {
        useCloud.setState((s) => ({ profiles: { ...s.profiles, [uid]: profile } }));
      } else if (createIfMissing && !snap.metadata.fromCache) {
        // First sign-in after verifying: create my public profile.
        const name = createIfMissing.displayName?.trim() || createIfMissing.email?.split('@')[0] || 'Me';
        void setDoc(doc(db, 'users', uid), { name: name.slice(0, 40), photo: null, updatedAt: serverTimestamp() }).catch((e) =>
          console.error('Could not create profile', e),
        );
      }
    },
    (err) => {
      // A profile we can't read falls back to the name in the group. Forget the
      // listener so it can be attached again later (e.g. after a token refresh).
      profileSubs.delete(uid);
      if (createIfMissing) console.error('Profile listener failed', err);
    },
  );
  profileSubs.set(uid, unsub);
}

/**
 * Names and photos of the open group's members (plus mine). Profiles already
 * fetched stay in the store, so switching back and forth costs nothing extra;
 * listeners for people not in the open group are stopped, so photos (~15 KB
 * each) of groups you don't open aren't downloaded at start-up.
 */
function syncProfiles(group: Group | undefined) {
  if (!activeUid) return;
  const wanted = new Set([activeUid, ...(group?.memberUids ?? [])]);
  for (const [uid, unsub] of profileSubs) {
    if (!wanted.has(uid)) {
      unsub();
      profileSubs.delete(uid);
    }
  }
  wanted.forEach((uid) => watchProfile(uid));
}

const newestFirst = (a: Entry, b: Entry) => b.createdAt - a.createdAt;

/**
 * Follows one group's entries: the newest `limit` of them, or all of them
 * (limit null) for a group whose running balances aren't there yet, because
 * its balances are then added up from the full history.
 */
function watchEntries(gid: string, limit: number | null) {
  stopEntries();
  const { db } = fb();
  const all = collection(db, 'groups', gid, 'entries');
  const q = limit === null ? all : query(all, orderBy('createdAt', 'desc'), limitTo(limit));
  const unsub = onSnapshot(
    q,
    { includeMetadataChanges: true }, // so "not synced yet" markers clear when the server confirms
    (snap) => {
      const list: Entry[] = [];
      const pending: string[] = [];
      snap.forEach((d) => {
        list.push(docToEntry(d.id, d.data({ serverTimestamps: 'estimate' })));
        if (d.metadata.hasPendingWrites) pending.push(d.id);
      });
      list.sort(newestFirst);
      // An answer from this device's cache may be short of the real history:
      // keep the last word on "are there older ones" until the server answers.
      const unsure = snap.metadata.fromCache && navigator.onLine;
      useCloud.setState((s) => {
        const mine = s.history.groupId === gid;
        const hasMore =
          limit === null ? false : snap.size >= limit ? true : unsure && mine ? s.history.hasMore : false;
        return {
          entries: { ...s.entries, [gid]: list },
          pending: { ...s.pending, [gid]: pending },
          ...(mine
            ? {
                history: {
                  ...s.history,
                  hasMore,
                  loadingMore: s.history.loadingMore && unsure,
                  synced: !snap.metadata.fromCache,
                },
              }
            : {}),
        };
      });
    },
    () => {
      // Typically: we were removed from the group. Drop its data.
      if (entriesSub?.gid === gid) stopEntries();
      useCloud.setState((s) => {
        const { [gid]: _e, ...entries } = s.entries;
        const { [gid]: _p, ...pending } = s.pending;
        return { entries, pending };
      });
    },
  );
  entriesSub = { gid, limit, unsub };
}

/**
 * Points the entry and profile listeners at the open group. Runs whenever the
 * groups change, another group is picked, or older entries are asked for.
 */
function syncActiveGroup() {
  if (!activeUid) return;
  const { groups, history } = useCloud.getState();
  const group = activeGroupOf(groups, usePrefs.getState().activeGroupId);
  syncProfiles(group);
  syncWaiting(group);
  if (!group) {
    stopEntries();
    return;
  }

  if (history.groupId !== group.id) {
    useCloud.setState({ history: newHistoryPaging(group.id) });
    return syncActiveGroup(); // again, with this group's first page
  }

  const hasLedger = group.balances !== undefined;
  if (!hasLedger && navigator.onLine) void backfillLedger(group.id);

  // Groups with running balances need only the newest page of history; older
  // groups need all of it until their balances have been filled in. A group
  // already followed in full stays that way until it's closed.
  const limit = hasLedger ? history.limit : null;
  if (entriesSub?.gid === group.id && (entriesSub.limit === limit || entriesSub.limit === null)) return;
  watchEntries(group.id, limit);
}

function startData(user: User) {
  stopData();
  activeUid = user.uid;
  const { db } = fb();

  watchProfile(user.uid, user);

  // A first, empty answer from this device's cache doesn't mean "no groups"
  // (e.g. a new phone): wait for the server, unless we're offline or it's slow.
  const fallback = setTimeout(() => useCloud.setState({ groupsLoaded: true }), 5000);
  base.push(() => clearTimeout(fallback));

  // Re-point the listeners when another group is opened or more history is asked for.
  base.push(
    usePrefs.subscribe((s, prev) => {
      if (s.activeGroupId !== prev.activeGroupId) syncActiveGroup();
    }),
    useCloud.subscribe((s, prev) => {
      if (s.history.limit !== prev.history.limit) syncActiveGroup();
    }),
  );

  base.push(
    onSnapshot(
      query(collection(db, 'groups'), where('memberUids', 'array-contains', user.uid)),
      { includeMetadataChanges: true }, // so we hear when the server confirms "no groups"
      (snap) => {
        const listed = new Set(snap.docs.map((d) => d.id));
        justLeft.forEach((gid) => !listed.has(gid) && justLeft.delete(gid));
        const groups = snap.docs
          .filter((d) => !justLeft.has(d.id))
          .map((d) => docToGroup(d.id, d.data({ serverTimestamps: 'estimate' })))
          .sort((a, b) => a.createdAt - b.createdAt);
        const settled = !snap.metadata.fromCache || groups.length > 0 || !navigator.onLine;
        useCloud.setState((s) => ({ groups, groupsLoaded: s.groupsLoaded || settled }));
        syncActiveGroup();
      },
      (err) => {
        // Not expected once signed in and verified. A dead listener would leave
        // the app frozen, so log it and start listening again (a few times).
        console.error('Groups listener failed', err);
        useCloud.setState({ groupsLoaded: true });
        if (restarts < 3 && activeUid === user.uid) {
          restarts++;
          setTimeout(() => activeUid === user.uid && startData(user), 2000 * restarts);
        }
      },
    ),
  );
}

let restarts = 0;

let started = false;
let paused = false;

/**
 * Stops listening and shows the loading screen, so nothing (like the sign-in
 * form) flashes up between signing out and the page reload that follows.
 */
export function pauseSync() {
  paused = true;
  stopData();
  useCloud.setState({ status: 'loading' });
}

export function startSync() {
  if (started) return;
  started = true;

  const setOnline = () => useCloud.setState({ online: navigator.onLine });
  window.addEventListener('online', setOnline);
  window.addEventListener('offline', setOnline);

  if (!isConfigured) return;
  void appCheckReady.then(listenToAuth);
}

function listenToAuth() {
  // onIdTokenChanged (not onAuthStateChanged) so we also notice when the
  // email becomes verified and the token is refreshed.
  let seq = 0;
  onIdTokenChanged(fb().auth, async (user) => {
    if (paused) return;
    const mine = ++seq;
    if (!user) {
      stopData();
      useCloud.setState({ status: 'signedOut', user: null, ...emptyData });
      usePrefs.getState().setSignedInHint(false);
      return;
    }
    usePrefs.getState().setSignedInHint(true);
    const info = { uid: user.uid, email: user.email ?? '', displayName: user.displayName };

    // The database checks the *token's* email_verified claim, not the user
    // object. Right after verifying, reload() already says "verified" while the
    // token still says otherwise; listening then would be refused. So go by
    // the token, and fetch a fresh one when they disagree (this listener then
    // runs again with it).
    let verified: boolean;
    try {
      verified = (await user.getIdTokenResult()).claims.email_verified === true;
      if (!verified && user.emailVerified) {
        await user.getIdToken(true);
        return;
      }
    } catch {
      verified = user.emailVerified; // offline with an expired token: trust the cached account
    }
    if (paused || mine !== seq) return; // a newer auth change arrived meanwhile

    if (!verified) {
      stopData();
      useCloud.setState({ status: 'unverified', user: info, ...emptyData });
      return;
    }
    if (activeUid !== user.uid) {
      restarts = 0;
      startData(user);
    }
    useCloud.setState({ status: 'ready', user: info });
  });
}
