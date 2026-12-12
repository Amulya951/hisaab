<p align="center">
  <img src="public/icons/icon-192.png" width="96" height="96" alt="Hisaab icon" />
</p>

<h1 align="center">Hisaab</h1>
<p align="center"><em>Split without the paywall.</em></p>

A free, self-hosted alternative to Splitwise for tracking shared expenses with flatmates, trips and office lunches.
It is built for one person (you) entering everything: no accounts, no backend, no ads. Your data stays in your browser.

<p align="center">
  <img src="docs/screenshots/balances.png" width="220" alt="Balances" />
  <img src="docs/screenshots/add-expense.png" width="220" alt="Add expense" />
  <img src="docs/screenshots/history.png" width="220" alt="History" />
</p>
<p align="center">
  <img src="docs/screenshots/exact-split.png" width="220" alt="Exact split" />
  <img src="docs/screenshots/light-mode.png" width="220" alt="Light mode" />
  <img src="docs/screenshots/welcome.png" width="220" alt="Welcome" />
</p>

## Features (v1)

- **Groups**: create, rename and delete groups ("PG", "Goa trip", "Office lunch"), each with its own members and expenses. You can add friends while creating a group (`Rahul, Priya, Amit`).
- **Members**: add, rename and remove friends. "Me" is always in every group. Someone who still owes or is owed money can't be removed. Someone who appears in old expenses is hidden rather than deleted, so history still shows their name.
- **Add expense in about 3 taps**: tap **+** → type the amount (already focused) → Enter → description (or tap a quick chip like 🍕 Food) → Save. Paid by defaults to Me, and the split defaults to everyone equally.
- **Two split modes**:
  - *Equally*: remainders are handled in paise (₹100 ÷ 3 = ₹33.34 + ₹33.33 + ₹33.33), so the shares always add up to the total.
  - *Exact amounts*: a live "₹300 left / ✓ Adds up" bar, and Save is refused until the amounts add up.
- **Balances**: "who pays whom", simplified with a greedy settlement algorithm that keeps the number of transfers small. Each person's net position is listed below it.
- **Settle up**: record a payment from a suggestion (one tap, editable for partial payments) or between any two people.
- **History**: newest first, grouped by day, showing your stake in each entry ("you lent ₹900"). Tap an entry to see per-person shares. Deleting asks for confirmation.
- **Copy summary**: one tap copies a WhatsApp-formatted summary:
  ```
  *Goa trip* · Hisaab
  Total spent: ₹3,500 (2 expenses)

  *Who pays whom*
  • Amit → Me: ₹500
  • Neha → Rahul: ₹166.67
  ...
  ```
- Dark mode by default, with a light mode toggle. Mobile-first layout, and an installable PWA that works fully offline.

## Quick start

```bash
npm install
npm run dev
```

Open http://localhost:5173.

**Try it on your phone during development:** run `npm run dev -- --host` and open the `Network:` URL it prints (your phone must be on the same Wi-Fi).
Over plain `http://192.168…` the app works, but the browser won't offer **Install**, because service workers need HTTPS. For that, see the next section.

| Script | What it does |
| --- | --- |
| `npm run dev` | Dev server with hot reload |
| `npm run build` | Type-check + production build into `dist/` (includes service worker + manifest) |
| `npm run preview` | Serve the production build locally (PWA + offline work here) |
| `npm test` | Run the Vitest unit tests (`npm run test:watch` for watch mode) |
| `npm run icons` | Regenerate favicon/PWA icons from `public/icon.png` |

## Install on your phone (PWA)

PWAs need to be served over **HTTPS**. `dist/` is a plain static site, so any free static host works:

1. `npm run build`
2. Upload the `dist/` folder to a static host, for example Netlify (drag and drop `dist/` onto app.netlify.com/drop), Cloudflare Pages, Vercel or GitHub Pages.
   Serve it from the **root of a domain** (e.g. `hisaab.example.com`). For a sub-path like `user.github.io/hisaab/`, set `base: '/hisaab/'` in `vite.config.ts` and change the manifest's `start_url`/`scope` to match.
3. Open the URL on your phone:
   - **Android (Chrome):** ⋮ menu → **Install app** (or **Add to Home screen**).
   - **iPhone (Safari):** Share button → **Add to Home Screen**.

Once installed it opens full-screen with the Hisaab icon and works with no network at all.

> **Where your data lives:** everything is stored in `localStorage` for that browser on that device. Clearing site data deletes it.
> On iPhone, the home-screen app has **separate storage** from Safari tabs, so pick one and stick to it (the installed app is the better choice: iOS doesn't auto-expire storage for home-screen apps).
> JSON backup/export is the first item on the v2 roadmap.

## How it works

### Money is integer paise
All amounts are stored as **integer paise** (₹12.50 → `1250`) and converted to rupees only for display (`lib/money.ts`). User input is parsed digit by digit, never through float arithmetic, so `19.99` is exactly `1999`. Amounts with more than 2 decimal places are rejected rather than silently rounded.

### Settlement algorithm (`lib/settle.ts`)
1. Compute each member's net balance (`lib/balances.ts`): payers are credited, sharers debited, and settlements move money back. Balances always sum to zero.
2. **Exact-match pass:** if a debtor owes exactly what a creditor is owed, pair them. One payment settles two people.
3. **Greedy pass:** repeatedly match the largest debtor with the largest creditor and transfer the smaller amount.

Each step clears at least one person, so there are at most *n − 1* transfers. Finding the true minimum is NP-hard (it reduces to subset-sum), and this greedy approach is the standard practical answer. The tests include a randomized check over 500 seeded scenarios: the transfers always zero every balance and never exceed *n − 1*.

## Project structure

```
public/
  icon.png                 ← your logo (source of truth)
  icons/                   ← generated: favicon-32, apple-touch-icon (180), icon-192, icon-512
assets/icon-original.png   ← untouched copy of the original upload
scripts/generate-icons.mjs ← sharp: pads to square (never stretches) + resizes
src/
  lib/                     ← pure functions + Vitest tests
    money.ts               formatINR / parseRupees (paise ⇄ ₹)
    split.ts               splitEqually (remainder-safe) / checkExactSplit
    balances.ts            net balances, total spent
    settle.ts              greedy debt simplification
    summary.ts             WhatsApp summary text
    upi.ts                 UPI deep links (v2)
    backup.ts              JSON export/import (v2)
    categories.ts          emoji categories (v2)
    stats.ts               monthly "my share" (v2)
  store/
    useHisaab.ts           Zustand store, persisted to localStorage
    useGroupView.ts        derived data for the active group (balances, transfers…)
  components/
    GroupSelector, GroupFormSheet, GroupHeader, MembersSheet,
    ExpenseForm, BalancesList, SettlementCard, SettleUpSheet, HistoryList
    ui/                    Sheet, ConfirmDialog, Toast, Avatar, EmptyState, styles
```

**Changing the icon:** replace `public/icon.png` (any size; it's padded to square if needed) and run `npm run icons`.

## Roadmap (v2)

Each item is already scaffolded: the data model has the fields, and the pure logic is written and tested where noted. What remains is mostly UI.

- [ ] **UPI payments.** `lib/upi.ts` builds `upi://pay?pa=…&pn=…&am=…&cu=INR` links (tested). `Member.upiId` exists, and `SettlementCard` already shows a **Pay via UPI** button when you owe someone who has a valid UPI ID.
  *To do:* a UPI ID field in the members sheet, plus a QR code (e.g. the `qrcode` package) for friends who pay you.
- [ ] **JSON backup.** `lib/backup.ts` has `createBackup` / `parseBackup` with versioning and validation (tested).
  *To do:* Export/Import buttons (download a Blob; read a file input), plus a monthly "you haven't backed up" nudge.
- [ ] **Monthly spending chart.** `lib/stats.ts#myMonthlyShare` returns only **my share** per month (not what I paid, not group totals), and ignores settlements (tested).
  *To do:* a bar chart screen across all groups.
- [ ] **Categories.** `lib/categories.ts` holds the emoji list, and `Expense.category` exists. Quick chips already put an emoji in descriptions, which History shows as the row icon.
  *To do:* a category picker in ExpenseForm, with auto-guessing from the description.
- [ ] **Multi-currency.** `Expense.foreign = { currency, amount, rate }` exists. `amount` stays the INR value, so balances need no changes.
  *To do:* a currency + rate input in ExpenseForm, and showing the original amount in History.
- [ ] Edit an existing expense (today: delete and re-add).
- [ ] Optional sync between devices (e.g. a tiny backend or a sync service), and friend logins.

## Tech

React 19 · Vite 8 · TypeScript · Tailwind CSS 4 · Zustand 5 · vite-plugin-pwa (Workbox) · Vitest · lucide-react
