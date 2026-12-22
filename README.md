<p align="center">
  <img src="public/icons/icon-192.png" width="96" height="96" alt="Hisaab icon" />
</p>

<h1 align="center">Hisaab</h1>
<p align="center"><em>Split without the paywall.</em></p>

A free, self-hosted alternative to Splitwise for tracking shared expenses with flatmates, trips and office lunches.
Everyone in a group signs in with their email and adds expenses from their own phone. Everyone sees every expense and the balances update live.
It runs on Firebase's free plan: no ads, no paywall, no server to maintain.

<p align="center">
  <img src="docs/screenshots/shared-group.png" width="220" alt="A shared group, seen by a member" />
  <img src="docs/screenshots/members-invite.png" width="220" alt="Members and invite links" />
  <img src="docs/screenshots/join.png" width="220" alt="Joining a group from a link" />
</p>
<p align="center">
  <img src="docs/screenshots/sign-in.png" width="220" alt="Sign in" />
  <img src="docs/screenshots/add-expense.png" width="220" alt="Add expense" />
  <img src="docs/screenshots/exact-split.png" width="220" alt="Exact split" />
</p>

## Features

**Shared groups (v2)**
- **Accounts, email only.** Sign up with an email and password, then confirm the email from the link Hisaab sends. There is no Google or phone sign-in. "Forgot password" sends a reset link.
- **Invite by link.** Share a group's invite link (on phones this opens the share sheet, so WhatsApp is one tap away). Whoever opens it signs up and joins the group.
  - **Personal links.** If you added "Rahul" by name before he had an account, tap **Invite** next to him. That link lets him take over *his* spot, so expenses already split with him become his. It works once.
  - The host can **reset** the group link at any time; the old one stops working.
- **Everyone adds expenses.** Anyone in a group can add expenses and record payments from their own phone. Changes appear on everyone else's phone within a second or two.
- **Who can change what.**
  - You can edit or delete expenses and payments **you** added.
  - The **host** (whoever created the group) can edit or delete **any** of them.
  - Only the host can rename or delete the group, add, rename or remove people, and create personal invite links.
  - Each entry shows who added it.
- **Profile photo.** Tap your avatar (top right) to add a photo and set your name. Your friends see them in the group, but never see your email.
- **Works offline.** Expenses you add with no signal are saved on the phone, marked with a small cloud icon until they upload, and sync automatically when you're back online.
- **Your old data comes along.** If you used Hisaab v1 on this device, a banner offers to move those groups into your account. You become the host and your friends become "not joined" people you can invite. A copy of the old data is kept on the device.
- **Backup.** Download all your groups as a JSON file from your account screen.

**Splitting (from v1)**
- **Add an expense in about 3 taps**: tap **+** → type the amount (already focused) → Enter → description (or tap a quick chip like 🍕 Food) → Save. Paid by defaults to you, and the split defaults to everyone equally.
- **Two split modes**:
  - *Equally*: remainders are handled in paise (₹100 ÷ 3 = ₹33.34 + ₹33.33 + ₹33.33), so the shares always add up to the total.
  - *Exact amounts*: a live "₹300 left / ✓ Adds up" bar, and Save is refused until the amounts add up.
- **Balances**: "who pays whom", simplified with a greedy settlement algorithm that keeps the number of transfers small.
- **Settle up**: record a payment from a suggestion (one tap, editable for partial payments) or between any two people.
- **History**: newest first, grouped by day, showing your stake in each entry ("you lent ₹900"). Tap an entry for per-person shares, who added it, and Edit.
- **Copy summary**: one tap copies a WhatsApp-formatted summary of who pays whom.
- Light mode by default, with a dark mode toggle. Mobile-first, with a three-column layout on desktop; installable as a PWA.

## Firebase

This copy is connected to the Firebase project in [`src/firebase/config.ts`](src/firebase/config.ts) (free **Spark** plan, Firestore in Mumbai). Deploying needs no environment variables: import the repo in Vercel and deploy.

> Those config values identify the project and are shipped to every visitor's browser; for Firebase that's normal and not a secret.
> What protects your data is [`firestore.rules`](firestore.rules) plus email verification. Real secrets never go in this repo (`.env*` files are git-ignored).

**After changing `firestore.rules`**, deploy them: `npx firebase-tools deploy --only firestore`. (`.firebaserc` points at the project.) When a release changes both the rules and the app, deploy the **rules first**, then the site: the rules accept what both the old and the new app send.

### Running your own copy (one time, free, about 10 minutes)

1. **Create a project** at [console.firebase.google.com](https://console.firebase.google.com). Google Analytics isn't needed.
2. **Turn on email sign-in:** **Build → Authentication → Get started → Sign-in method → Email/Password** → enable the first switch only → **Save**.
   - Recommended: **Settings → Password policy** → require at least **8 characters**. Also check that **Settings → User actions → Email enumeration protection** is on.
3. **Create the database:** **Build → Firestore Database → Create database** → a location near your group → **production mode**.
4. **Install the security rules:** paste [`firestore.rules`](firestore.rules) into the **Rules** tab and **Publish**, or run `npx firebase-tools deploy --only firestore --project <your-project-id>`. **Don't skip this.**
5. **Register a web app:** **Project settings (⚙) → Your apps → Web `</>`**. Put its `apiKey`, `authDomain`, `projectId` and `appId` into `src/firebase/config.ts`, and your project id into `.firebaserc`.
   *(Or leave the file alone and set `VITE_FIREBASE_API_KEY`, `VITE_FIREBASE_AUTH_DOMAIN`, `VITE_FIREBASE_PROJECT_ID` and `VITE_FIREBASE_APP_ID` in Vercel's environment variables. They take precedence.)*
6. **Optional, against scripted abuse: App Check.** Create a reCAPTCHA v3 key for your domain, register the web app under **Build → App Check** with it, and set `VITE_RECAPTCHA_SITE_KEY` in Vercel. Watch the App Check metrics for a few days, then turn on enforcement for Firestore and Authentication. Without the key, none of this code is even downloaded.

**What the free plan covers:** Firestore allows 50,000 reads and 20,000 writes per day and 1 GiB of storage, which is far more than a few groups of friends use. Profile photos are resized on the phone to a small JPEG (about 15 KB) and stored in Firestore. Firebase Storage would need the paid plan.

## Run it locally

```bash
npm install
npm run dev        # http://localhost:5173, uses the real Firebase project
npm run dev:emu    # same, but against local Firebase emulators (needs Java 21+)
```

With `dev:emu`, nothing touches the real project and no real emails are sent; the verify screen links to the emulator's list of verification links. Emulator data is wiped when you stop it.

| Script | What it does |
| --- | --- |
| `npm run dev` | Dev server with hot reload, using the real Firebase project |
| `npm run dev:emu` | Firebase Auth + Firestore emulators and the dev server, all local |
| `npm run build` | Type-check + production build into `dist/` (includes service worker + manifest) |
| `npm run preview` | Serve the production build locally |
| `npm test` | Vitest unit tests (money, splits, balances, settle-up, permissions, invites, migration) |
| `npm run test:rules` | Security-rules tests against the Firestore emulator (needs Java 21+) |
| `npm run icons` | Regenerate favicon/PWA icons from `public/icon.png` |
| `npm run og-card` | Regenerate `public/og-card.png` (the link-preview picture) from `scripts/og-card.svg` |

## Security

- **Your account is yours.** Passwords are handled by Firebase Authentication (stored only as salted hashes) and never by Hisaab.
  - Until you click the link in the confirmation email, the database refuses *every* request from your account. So nobody can sign up with your email address and pass as you.
  - Sign-in errors never reveal whether an email has an account, and Firebase rate-limits password guessing.
- **Groups are private.** Only accounts in a group can read it. Nobody can add *someone else's* account to a group; you can only add your own, by opening an invite.
- **Expenses are signed.** Every expense records the account that added it, and the server checks that it really is that account. Only that person, or the host, can edit or delete it.
  - Deleted expenses are kept as hidden records, so nothing silently disappears.
- **The money always adds up.** The server checks that an expense's shares are whole paise that add up exactly to it, and that the group's running balances add up to zero and change only together with the expense or payment that moves them. Two phones changing the same entry at the same moment can't both apply their change. Times are the server's, not the phone's.
- **No flooding.** The app sends a change only once however often a button is tapped, and at most 20 changes a minute per tab.
- **Invite links** carry a 144-bit random token, so they can't be guessed.
  - Personal links work once, and only for the spot they were made for.
  - Only the host can make personal links or reset the group link.
- **Payments are confirmed.** A payment you record waits until whoever received it says it arrived (or that it didn't, which removes it). The host can confirm for others, but not the host's own payments unless the receiver has no account in the group.
- **Leaving.** Anyone but the host can leave a group once their balance is exactly zero and none of their payments is waiting to be confirmed; the server checks it at that moment. Their past expenses stay, and coming back by the group link returns them to the same spot. If an expense that includes them arrives later, they show up again in Balances, marked "Left".
  - Group links stop working after 30 days; the host can make a new one at any time.
- **Shared devices.** Signing out also wipes this device's offline copy of your groups. Changing your password signs out your other devices.
- **Profiles.** Friends in your groups can see your name and photo. Your email is never shown to them.
- **Browser protections.** A Content-Security-Policy lets the page run only its own scripts and talk only to Firebase, so injected code has nowhere to go. The site can't be shown inside another website's frame (this stops click-jacking tricks), browsers may not guess file types, and other sites only ever see the site's address, never a full link, so an invite token can't leak. HTTPS is always on. All set in [`vercel.json`](vercel.json).
- **Tested.** All of the above is enforced by [`firestore.rules`](firestore.rules) and covered by 85 rules tests (`npm run test:rules`). Hiding a button in the app is never the only protection.

## Install on your phone (PWA)

Open your Vercel URL on your phone:
- **Android (Chrome):** ⋮ menu → **Install app**.
- **iPhone (Safari):** Share → **Add to Home Screen**.

> **iPhone tip:** links (including invite links) open in Safari, and the home-screen app has separate storage from Safari.
> To join from a link, sign in and join in Safari. Then sign in to the home-screen app with the same account, and the group is there.

## How it works

### Data model
```
users/{uid}                    name, photo                     ← your public profile
groups/{groupId}               name, hostUid, members{…}, memberUids[], inviteToken
groups/{groupId}/entries/{id}  expense or payment, createdBy, deleted
invites/{token}                groupId, memberId (personal links)
```
A group's **members** are spots that can exist before anyone joins ("Rahul"); expenses refer to spots, not accounts. Joining attaches your account to a spot.

### Money is integer paise
All amounts are stored as **integer paise** (₹12.50 → `1250`) and converted to rupees only for display (`lib/money.ts`). User input is parsed digit by digit, never through float arithmetic, so `19.99` is exactly `1999`.

### Settlement algorithm (`lib/settle.ts`)
1. Compute each member's net balance (`lib/balances.ts`): payers are credited, sharers debited, and settlements move money back. Balances always sum to zero.
2. **Exact-match pass:** if a debtor owes exactly what a creditor is owed, pair them.
3. **Greedy pass:** repeatedly match the largest debtor with the largest creditor and transfer the smaller amount.

Each step clears at least one person, so there are at most *n − 1* transfers. Finding the true minimum is NP-hard, and greedy is the standard practical answer. The tests check 500 seeded random scenarios.

## Project structure

```
firestore.rules            ← who can read/write what (the security model)
rules-tests/               ← tests for the rules, run against the emulator
tests/                     ← checks on project files: colour contrast, theme colours, no emoji, the re2js stand-in
vercel.json                ← hosting: caching and the browser security headers (incl. the CSP)
public/icon.png            ← your logo (source of truth); icons/ are generated from it
public/robots.txt, sitemap.xml, og-card.png   ← for search engines and link previews
scripts/                   ← icon and link-preview generators (og-card.svg is the preview's artwork)
src/
  index.css                design tokens: colours (light + dark), type, spacing, keyframes
  firebase/
    config.ts              which Firebase project this copy uses (public values, not secrets)
    app.ts                 Firebase setup (real project or local emulators)
    auth.ts                sign up / in / out, verification, password reset + change
    sync.ts                live listeners → store/useCloud.ts
    actions.ts             every write (groups, people, expenses, invites, profile, migration)
    guard.ts               sends each change once, at most 20 a minute per tab
    convert.ts             Firestore ⇄ app types
  lib/                     pure functions + Vitest tests
    money, moneyFlow, split, balances, ledger, settle, summary, permissions, invite, migrate, backup, upi,
    categories, stats, rateLimit, errors
  store/
    useCloud.ts            live mirror of your Firestore data
    usePrefs.ts            per-device settings (theme, active group, pending invite)
    useGroupView.ts        derived data for the active group (balances, "You", permissions…)
  components/              screens and sheets: LandingSection (signed-out home), AuthCard, PrivacyTerms,
                           AuthScreen, VerifyEmailScreen, ProfileSheet, JoinSheet,
                           MembersSheet, ExpenseForm, BalancesList, HistoryList, SettleUpSheet, …
    layout/                desktop only: DesktopFrame (the grid), Rail (groups), SidePanel (actions)
    ui/                    shared building blocks: Sheet, ConfirmDialog, Avatar, Money, Stamp, Toast, icons, styles
  motion/                  animation timings, the lazily loaded animation engine, the theme-switch reveal
  vendor/                  re2js-lite.ts, a small stand-in for a large Firebase dependency (the file explains why)
  utils/                   clipboard, share, image (photo resize), download, date, id, useMediaQuery
```

## Roadmap

- [ ] **Leave a group / hand over host.** Today the host can remove people, but members can't leave on their own, and the host role can't be transferred.
- [ ] **UPI payments.** `lib/upi.ts` builds `upi://pay` links (tested) and `SettlementCard` already shows **Pay via UPI** when the payee has a UPI ID. *To do:* a UPI ID field on your profile.
- [ ] **Import a backup.** Export works; `lib/backup.ts#parseBackup` is written and tested. *To do:* an import button.
- [ ] **Monthly spending chart** (`lib/stats.ts#myMonthlyShare` is ready), **categories** (`lib/categories.ts`), **multi-currency** (`Expense.foreign`).

## Tech

React 19 · Vite 8 · TypeScript · Tailwind CSS 4 · Zustand 5 · Firebase (Auth + Firestore) · vite-plugin-pwa (Workbox) · Vitest · lucide-react · Motion · Number Flow · Fraunces + Geist (self-hosted fonts)
