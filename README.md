# Spendy

An iPhone budgeting app for one person: it pulls transactions from your UK
banks (Lloyds, Monzo, Revolut, Amex) through **Endute Connect**, sorts them into
categories, shows a weekly (Monday to Sunday) breakdown against your budgets,
and sends a push alert at your heads-up level (80% by default) and again when a
category goes over.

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
| `src/app/(tabs)/index.tsx` | This week: summary card and category bars |
| `src/app/(tabs)/transactions.tsx` | All transactions, search |
| `src/app/(tabs)/budgets.tsx` | Weekly budget per category, add a category |
| `src/app/category/[id].tsx` | One category: its week, 6-week trend, edit budget |
| `src/app/transaction/[id].tsx` | Move a transaction to another category, "always" rule, mark transfer |
| `src/app/add-category.tsx` | New category: name, budget, colour, icon |
| `src/app/settings.tsx` | Sign in, linked banks, consent expiry, sync now, alert settings |
| `src/components/cloud-loader.tsx` | Launch animation: drifting clouds, floating £ coins |
| `src/lib/store.tsx` | App data: sample mode, or live from Supabase |
| `supabase/functions/_shared/` | Week, budget and categorisation logic, shared by app and backend |
| `supabase/functions/sync/` | The bank sync and alert sender |
| `supabase/functions/endute-webhook/` | Runs the sync when Endute says new data arrived |
| `supabase/migrations/` | Database tables, security rules, 4-hourly schedule |
| `scripts/endute-check.mjs` | Prints your accounts and transactions to prove the bank link |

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

### 4. Optional: instant updates

In the Endute portal → Webhooks, add
`https://<ref>.supabase.co/functions/v1/endute-webhook`, then
`supabase secrets set ENDUTE_WEBHOOK_SECRET=whsec_...`.

### 5. TestFlight

```powershell
eas build --profile production --platform ios
eas submit --platform ios
```

## How the numbers work

- **Week**: Monday to Sunday, UK dates.
- **Monthly bills** (Bills and Subscriptions): each payment counts 12 ÷ 52 of its
  amount in every week within a month of it, so rent doesn't make one week look
  terrible.
- **Money in** is shown for information and never raises a budget.
- **Transfers** between your own accounts (equal and opposite, within 2 days)
  don't count as spending. You can mark or unmark any transaction.
- **Categorising**: your own rules first ("always use this for Tesco"), then
  Endute's category (for example "Food & Dining > Groceries"), then a starter
  list of UK merchants, then the card's merchant code, else Other.
- **Alerts**: once per category per level per week.

## Checks

```powershell
npx tsc --noEmit            # types
npx eslint .                # lint
node scripts/test-shared.mts  # budget maths
```
