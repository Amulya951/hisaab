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
- Dark mode by default, with a light mode toggle. Mobile-first layout, installable as a PWA.

## Set up Firebase (one time, free, about 10 minutes)

Hisaab stores accounts and groups in **your own** Firebase project on the free **Spark** plan. No credit card is needed.

1. **Create a project.** Go to [console.firebase.google.com](https://console.firebase.google.com) → **Create a project** (e.g. `hisaab`). Google Analytics isn't needed.
2. **Turn on email sign-in.** **Build → Authentication → Get started → Sign-in method → Email/Password** → enable the first switch only (leave *Email link* off) → **Save**.
   - Recommended: **Authentication → Settings → Password policy** → require at least **8 characters**. The app asks for 8, and this enforces it on the server too.
   - Check that **Authentication → Settings → User actions → Email enumeration protection** is on (the default for new projects). It stops anyone from using the sign-in form to find out who has an account.
3. **Create the database.** **Build → Firestore Database → Create database** → choose a location near your group (e.g. `asia-south1 (Mumbai)`) → **Start in production mode**.
4. **Install the security rules.** In Firestore, open the **Rules** tab, replace everything with the contents of [`firestore.rules`](firestore.rules), and click **Publish**.
   *(Or with the CLI: `npx firebase-tools deploy --only firestore:rules --project <your-project-id>`.)*
   **Don't skip this step.** The rules are what keep groups private and enforce who can edit what.
5. **Register the web app.** **Project settings (⚙) → Your apps → Web `</>`** → nickname `Hisaab` → **Register app** (skip Firebase Hosting). Note the `apiKey`, `authDomain`, `projectId` and `appId` values from the config it shows.
6. **Give the values to Vercel.** In your Vercel project, go to **Settings → Environment Variables** and add these for *Production* (and *Preview* if you use preview deploys):

   | Name | Value |
   | --- | --- |
   | `VITE_FIREBASE_API_KEY` | `apiKey` |
   | `VITE_FIREBASE_AUTH_DOMAIN` | `authDomain` (e.g. `hisaab-1234.firebaseapp.com`) |
   | `VITE_FIREBASE_PROJECT_ID` | `projectId` |
   | `VITE_FIREBASE_APP_ID` | `appId` |

   Then **Deployments → ⋯ → Redeploy**. Until these are set, the site shows a "not connected to Firebase yet" screen.

> These four values identify your project and end up in the page's JavaScript; for Firebase that's normal and not a secret.
> What protects your data is the security rules from step 4. Real secrets never go in this repo (`.env*` files are git-ignored).

**What the free plan covers:** Firestore allows 50,000 reads and 20,000 writes per day and 1 GiB of storage, which is far more than a few groups of friends use. Profile photos are resized on the phone to a small JPEG (about 15 KB) and stored in Firestore. Firebase Storage would need the paid plan.

## Run it locally

```bash
npm install
cp .env.example .env.local   # fill in the four VITE_FIREBASE_* values
npm run dev                  # http://localhost:5173
```

**Or without a Firebase project:** `npm run dev:emu` starts local Firebase emulators (they need Java 21+) plus the dev server. No real emails are sent; the verify screen links to the emulator's list of verification links.

| Script | What it does |
| --- | --- |
| `npm run dev` | Dev server with hot reload (uses `.env.local`, or the emulators if it has no keys) |
| `npm run dev:emu` | Firebase Auth + Firestore emulators and the dev server, all local |
| `npm run build` | Type-check + production build into `dist/` (includes service worker + manifest) |
| `npm run preview` | Serve the production build locally |
| `npm test` | Vitest unit tests (money, splits, balances, settle-up, permissions, invites, migration) |
| `npm run test:rules` | Security-rules tests against the Firestore emulator (needs Java 21+) |
| `npm run icons` | Regenerate favicon/PWA icons from `public/icon.png` |

## Security

- **Your account is yours.** Passwords are handled by Firebase Authentication (stored only as salted hashes) and never by Hisaab.
  - Until you click the link in the confirmation email, the database refuses *every* request from your account. So nobody can sign up with your email address and pass as you.
  - Sign-in errors never reveal whether an email has an account, and Firebase rate-limits password guessing.
- **Groups are private.** Only accounts in a group can read it. Nobody can add *someone else's* account to a group; you can only add your own, by opening an invite.
- **Expenses are signed.** Every expense records the account that added it, and the server checks that it really is that account. Only that person, or the host, can edit or delete it.
  - Deleted expenses are kept as hidden records, so nothing silently disappears.
- **Invite links** carry a 144-bit random token, so they can't be guessed.
  - Personal links work once, and only for the spot they were made for.
  - Only the host can make personal links or reset the group link.
- **Shared devices.** Signing out also wipes this device's offline copy of your groups. Changing your password signs out your other devices.
- **Profiles.** Friends in your groups can see your name and photo. Your email is never shown to them.
- **Tested.** All of the above is enforced by [`firestore.rules`](firestore.rules) and covered by 34 rules tests (`npm run test:rules`). Hiding a button in the app is never the only protection.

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
public/icon.png            ← your logo (source of truth); icons/ are generated from it
src/
  firebase/
    app.ts                 Firebase setup (real project or local emulators)
    auth.ts                sign up / in / out, verification, password reset + change
    sync.ts                live listeners → store/useCloud.ts
    actions.ts             every write (groups, people, expenses, invites, profile, migration)
    convert.ts             Firestore ⇄ app types
  lib/                     pure functions + Vitest tests
    money, split, balances, settle, summary, permissions, invite, migrate, backup, upi, categories, stats
  store/
    useCloud.ts            live mirror of your Firestore data
    usePrefs.ts            per-device settings (theme, active group, pending invite)
    useGroupView.ts        derived data for the active group (balances, "You", permissions…)
  components/              AuthScreen, VerifyEmailScreen, ProfileSheet, JoinSheet, MembersSheet,
                           ExpenseForm, BalancesList, HistoryList, SettleUpSheet, …
  utils/                   clipboard, share, image (photo resize), download, date, id
```

## Roadmap

- [ ] **Leave a group / hand over host.** Today the host can remove people, but members can't leave on their own, and the host role can't be transferred.
- [ ] **UPI payments.** `lib/upi.ts` builds `upi://pay` links (tested) and `SettlementCard` already shows **Pay via UPI** when the payee has a UPI ID. *To do:* a UPI ID field on your profile.
- [ ] **Import a backup.** Export works; `lib/backup.ts#parseBackup` is written and tested. *To do:* an import button.
- [ ] **Monthly spending chart** (`lib/stats.ts#myMonthlyShare` is ready), **categories** (`lib/categories.ts`), **multi-currency** (`Expense.foreign`).

## Tech

React 19 · Vite 8 · TypeScript · Tailwind CSS 4 · Zustand 5 · Firebase (Auth + Firestore) · vite-plugin-pwa (Workbox) · Vitest · lucide-react
