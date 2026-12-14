import { onIdTokenChanged, type User } from 'firebase/auth';
import { collection, doc, onSnapshot, query, setDoc, where, type Unsubscribe } from 'firebase/firestore';
import { fb, isConfigured } from './app';
import { docToEntry, docToGroup, docToProfile } from './convert';
import { emptyData, useCloud } from '../store/useCloud';
import type { Entry } from '../types';

/**
 * Keeps store/useCloud.ts in sync with Firestore for the signed-in account:
 *
 *   auth state ─┬─ my profile            users/{uid}
 *               ├─ my groups             groups where memberUids contains uid
 *               ├─ each group's entries  groups/{gid}/entries
 *               └─ group-mates' profiles users/{uid} (names + photos)
 *
 * Listeners fire instantly for this device's own writes (even offline) and
 * within a second or two for other people's.
 */

let activeUid: string | null = null;
const base: Unsubscribe[] = [];
const entrySubs = new Map<string, Unsubscribe>();
const profileSubs = new Map<string, Unsubscribe>();

function stopData() {
  base.splice(0).forEach((u) => u());
  entrySubs.forEach((u) => u());
  entrySubs.clear();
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
        void setDoc(doc(db, 'users', uid), { name: name.slice(0, 40), photo: null, updatedAt: Date.now() }).catch((e) =>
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

function watchEntries(gid: string) {
  if (entrySubs.has(gid)) return;
  const { db } = fb();
  const unsub = onSnapshot(
    collection(db, 'groups', gid, 'entries'),
    { includeMetadataChanges: true }, // so "not synced yet" markers clear when the server confirms
    (snap) => {
      const list: Entry[] = [];
      const pending: string[] = [];
      snap.forEach((d) => {
        list.push(docToEntry(d.id, d.data()));
        if (d.metadata.hasPendingWrites) pending.push(d.id);
      });
      list.sort((a, b) => b.createdAt - a.createdAt);
      useCloud.setState((s) => ({ entries: { ...s.entries, [gid]: list }, pending: { ...s.pending, [gid]: pending } }));
    },
    () => {
      // Typically: we were removed from the group. Drop its data.
      entrySubs.get(gid)?.();
      entrySubs.delete(gid);
      useCloud.setState((s) => {
        const { [gid]: _e, ...entries } = s.entries;
        const { [gid]: _p, ...pending } = s.pending;
        return { entries, pending };
      });
    },
  );
  entrySubs.set(gid, unsub);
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

  base.push(
    onSnapshot(
      query(collection(db, 'groups'), where('memberUids', 'array-contains', user.uid)),
      { includeMetadataChanges: true }, // so we hear when the server confirms "no groups"
      (snap) => {
        const groups = snap.docs.map((d) => docToGroup(d.id, d.data())).sort((a, b) => a.createdAt - b.createdAt);
        const settled = !snap.metadata.fromCache || groups.length > 0 || !navigator.onLine;
        useCloud.setState((s) => ({ groups, groupsLoaded: s.groupsLoaded || settled }));

        // Follow each group's entries; stop following groups we left.
        const ids = new Set(groups.map((g) => g.id));
        groups.forEach((g) => watchEntries(g.id));
        for (const [gid, unsub] of entrySubs) {
          if (!ids.has(gid)) {
            unsub();
            entrySubs.delete(gid);
          }
        }
        // Names and photos of everyone who has joined my groups.
        groups.flatMap((g) => g.memberUids).forEach((uid) => watchProfile(uid));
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

  // onIdTokenChanged (not onAuthStateChanged) so we also notice when the
  // email becomes verified and the token is refreshed.
  let seq = 0;
  onIdTokenChanged(fb().auth, async (user) => {
    if (paused) return;
    const mine = ++seq;
    if (!user) {
      stopData();
      useCloud.setState({ status: 'signedOut', user: null, ...emptyData });
      return;
    }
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
