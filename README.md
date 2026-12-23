# Spendy

An iPhone budgeting app for one person: it pulls transactions from your UK
banks (Lloyds, Monzo, Revolut, Amex) through **Endute Connect**, sorts them into
categories, shows each month against your monthly budgets (tap a week to see it
Monday to Sunday), and sends a push alert at your heads-up level (80% by
default) and again when a category goes over for the month.

Built with Expo (React Native, TypeScript), so it is developed on Windows and
compiled for iPhone on Expo's cloud Macs. The backend is Supabase.

```
iPhone app (Expo)  ──reads/writes──▶  Supabase (Postgres + RLS)
                                          ▲
                     every 4h / webhook   │ sync Edge Function
                                          ▼
                                    Endute Connect API ──▶ your banks
```

The bank key (`edk_…`) lives only in Supabase secrets. The app never sees it.

## What's in here

| Path | What it is |
| --- | --- |
| `src/app/(tabs)/index.tsx` | This month: summary card, its weeks, category bars |
| `src/app/week/[from].tsx` | One week: everyday spending by day and category, bills paid, transactions |
| `src/app/(tabs)/transactions.tsx` | All transactions, search |
| `src/app/(tabs)/budgets.tsx` | Monthly budget per category, add a category |
| `src/app/category/[id].tsx` | One category: its month, week by week, 6-month trend, edit budget |
| `src/app/transaction/[id].tsx` | Move a transaction to another category, "always" rule, mark transfer |
| `src/app/add-category.tsx`, `edit-category/[id].tsx` | Add or change a category: any emoji, name, budget, colour |
| `src/app/settings.tsx` | Sign in, linked banks, consent expiry, sync now, alert settings |
| `src/components/cloud-loader.tsx` | Launch animation: drifting clouds, floating £ coins |
| `src/lib/store.tsx` | App data: sample mode, or live from Supabase |
| `supabase/functions/_shared/` | Month, week, budget and categorisation logic, shared by app and backend |
| `supabase/functions/sync/` | The bank sync and alert sender |
| `supabase/functions/endute-webhook/` | Runs the sync when Endute says new data arrived |
| `supabase/migrations/` | Database tables, security rules, 4-hourly schedule |
| `scripts/endute-check.mjs` | Prints your accounts and transactions to prove the bank link |
| `.github/workflows/deploy.yml` | Puts every change live: Supabase, then an app update or a new TestFlight build |

Until the backend is connected, the app runs on **sample data** so you can try
every screen. Budgets and categories you change are saved on the phone.

## Setup, step by step (Windows)

You need: Node.js 20 or newer (nodejs.org), a free Expo account (expo.dev), a
free Supabase account (supabase.com), your Endute account, and your Apple
Developer membership.

### 1. Run it on your iPhone with sample data (about 15 minutes)

```powershell
cd spendy
npm install
npx expo start
```

Native tabs, Sign in with Apple and push need a *development build* rather than
Expo Go:

```powershell
npm install -g eas-cli
eas login
eas init                    # links this folder to your Expo account
eas device:create           # registers your iPhone (opens a link on the phone)
eas build --profile development --platform ios
```

When the build finishes, open its link on your iPhone to install it, then run
`npx expo start` and scan the QR code. Changes you save on the PC appear on the
phone straight away.

If the bundle ID `com.libanam.spendy` in `app.json` is taken, change it to
anything unique, such as `com.<yourname>.spendy`.

### 2. Prove the bank link (Endute)

1. In the Endute portal, create an API key (starts `edk_`, shown once) and link
   the sandbox bank first, then your real banks.
2. On your PC:
   ```powershell
   $env:ENDUTE_API_KEY="edk_..."; node scripts/endute-check.mjs
   ```
   You should see each account and its last 30 days of transactions.

### 3. Backend (Supabase)

```powershell
npm install -g supabase
supabase login
supabase link --project-ref <your-project-ref>
supabase db push --remote              # creates tables, security rules, schedule
supabase secrets set ENDUTE_API_KEY=edk_... SYNC_SECRET=<long random text>
supabase functions deploy sync --no-verify-jwt
supabase functions deploy endute-webhook --no-verify-jwt
```

Then in the Supabase dashboard:

- **Authentication → Providers → Apple**: turn it on and add your bundle ID
  (`com.libanam.spendy`) as a client ID.
- **Project Settings → Vault**: add `project_url` (`https://<ref>.supabase.co`)
  and `sync_secret` (the same text as `SYNC_SECRET`). The 4-hourly job reads these.
- Copy `.env.example` to `.env` and fill in the project URL and **anon** key
  (Project Settings → API).

Sign in with Apple once in the app (Settings), then find your user ID in
Authentication → Users and run:

```powershell
supabase secrets set OWNER_USER_ID=<your user id>
```

Tap **Sync now** in Settings. Your real transactions replace the sample data.

The first sync reads about three months. Anything older that the bank holds is brought
in after that, about three months at a time (newest first, up to a minute per sync), so a
long history takes a sync or two; tap **Sync now** again to finish sooner. How far back
each account has got is kept in `accounts.history_from`.

### 4. Optional: instant updates

In the Endute portal → Webhooks, add
`https://<ref>.supabase.co/functions/v1/endute-webhook`, then
`supabase secrets set ENDUTE_WEBHOOK_SECRET=whsec_...`.

### 4b. Optional: shop logos

Payments show the shop's logo when Spendy can find one. Make a free account at
[logo.dev](https://www.logo.dev), copy its **secret** key (`sk_…`, under API keys), and
store it only in Supabase (Project Settings → Edge Functions → Secrets, or
`supabase secrets set LOGO_DEV_SECRET_KEY=sk_...`). Never put it in the app or GitHub.

Each sync looks up shops it hasn't seen, once each, and keeps the logo in Supabase
storage. The first couple of syncs work through your whole history (up to 80 shops a
sync, to stay under Logo.dev's rate limit); tap **Sync now** again to finish sooner.
Shops with no logo are asked about again after 30 days. Without the key, payments
simply keep their category tile.

### 5. TestFlight

```powershell
npm run ship    # eas build --platform ios --profile production --auto-submit
```

## Updates (automatic)

Every push to `main` runs `.github/workflows/deploy.yml` on GitHub:

1. **Supabase**: `supabase db push` and the two Edge Functions are deployed.
2. **The app**: if the TestFlight build on your phone can take the change, it
   gets an over-the-air update. Spendy downloads it next time you open it and
   shows **New version ready · Tap to restart** (or applies it on the next
   launch). If the change needs a new build (icon, splash screen, a new native
   package), a new build is made and sent to TestFlight; update it from the
   TestFlight app.

One-time setup: GitHub secrets `EXPO_TOKEN` and `SUPABASE_ACCESS_TOKEN`
(Settings → Secrets and variables → Actions), and the App Store Connect API key
stored on Expo with `eas credentials --platform ios` → production → App Store
Connect: Manage your API Key. Each run is listed under the repo's **Actions**
tab. If one fails, `scripts/update.ps1` does the Supabase part from your PC.

## How the numbers work

- **Budgets are monthly**, for calendar months (the 1st to the last day).
  Weekly budgets set before 21 Dec 2026 were converted at × 52 ÷ 12.
- **Weeks** run Monday to Sunday (UK dates) and are cut at the month's edges,
  so a month's weeks add up exactly to the month.
- **A week's budget** is the month's everyday budgets shared out by day: a
  7-day week in a 31-day month gets 7/31 of each.
- **Monthly bills** (Bills and Subscriptions) count only against the month. A
  week lists what was paid in it but gives them no weekly budget, so rent
  never makes one week look over.
- **A spread payment**, like yearly insurance, counts one equal share a month
  from the month it was paid (open it and switch on "Spread across months"). In
  a week its share is listed with the bills. Money out, the Transactions tab
  and the spreadsheet export keep the full amount, on the day it was paid.
- **Pending payments** count straight away. When one clears, the bank replaces it
  with a new entry, and what you chose on it (category, transfer, spread) moves
  across: same account and payee, the same amount or within 5%, and dates up to
  10 days apart (`_shared/pending.ts`).
- **Money in** is shown for information and never raises a budget.
- **Transfers** between your own accounts (equal and opposite, within 2 days)
  don't count as spending. You can mark or unmark any transaction.
- **Categorising**: your own rules first ("always use this for Tesco"), then
  Endute's category (for example "Food & Dining > Groceries"), then a starter
  list of UK merchants, then the card's merchant code, else Other.
- **Alerts**: about monthly budgets, once per category per level per month.

## Checks

```powershell
npx tsc --noEmit            # types
npx eslint .                # lint
npm test                     # unit tests; coverage must stay at 100%
```
