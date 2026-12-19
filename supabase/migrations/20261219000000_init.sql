-- Budgeting app: v1 schema. Single user (Liban), but every table is locked
-- to its owner with row-level security so the app's public key can only ever
-- read your own rows.

create extension if not exists pg_cron;
create extension if not exists pg_net;

-- Bank accounts, mirrored from Endute.
create table public.accounts (
  id uuid primary key,                    -- Endute account id
  user_id uuid not null references auth.users on delete cascade,
  institution text not null,
  name text not null,
  account_type text,
  masked_identifier text,
  currency text not null default 'GBP',
  status text,
  balance numeric(17,4),
  balance_fetched_at timestamptz,
  last_synced_at timestamptz,
  consent_renewal_due timestamptz,
  updated_at timestamptz not null default now()
);

create table public.categories (
  user_id uuid not null references auth.users on delete cascade,
  id text not null,
  name text not null,
  emoji text not null default '📦',
  color text not null default '#64748B',
  weekly_budget numeric(12,2),
  spread_monthly boolean not null default false,
  sort int not null default 100,
  builtin boolean not null default false,
  primary key (user_id, id)
);

create table public.transactions (
  id uuid primary key,                    -- Endute transaction id
  user_id uuid not null references auth.users on delete cascade,
  account_id uuid not null references public.accounts on delete cascade,
  booking_date date not null,
  value_date date,
  amount numeric(15,2) not null,          -- negative = money out
  currency text not null default 'GBP',
  description text not null,
  counterparty text,
  merchant_name text,
  enrichment_category text,
  brand_domain text,
  merchant_category_code text,
  pending boolean not null default false,
  category_id text not null default 'other',
  category_locked boolean not null default false, -- set by the user; sync won't change it
  is_transfer boolean not null default false,
  transfer_locked boolean not null default false,
  created_at timestamptz not null default now()
);
create index transactions_user_date on public.transactions (user_id, booking_date desc);

-- "Tesco is always Groceries": learned when you recategorise.
create table public.rules (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users on delete cascade,
  match text not null,
  category_id text not null,
  created_at timestamptz not null default now(),
  unique (user_id, match)
);

create table public.settings (
  user_id uuid primary key references auth.users on delete cascade,
  warn_at numeric(3,2) not null default 0.80 check (warn_at between 0.10 and 0.99),
  notify_warning boolean not null default true,
  notify_over boolean not null default true
);

create table public.device_tokens (
  token text primary key,                 -- Expo push token
  user_id uuid not null references auth.users on delete cascade,
  updated_at timestamptz not null default now()
);

-- One alert per category, per level, per week.
create table public.alerts_sent (
  user_id uuid not null references auth.users on delete cascade,
  week_start date not null,
  category_id text not null,
  level text not null check (level in ('warning','over')),
  sent_at timestamptz not null default now(),
  primary key (user_id, week_start, category_id, level)
);

create table public.sync_runs (
  id bigint generated always as identity primary key,
  started_at timestamptz not null default now(),
  finished_at timestamptz,
  ok boolean,
  new_transactions int,
  detail text
);

-- Row-level security: you can see and change only your own rows.
alter table public.accounts enable row level security;
alter table public.categories enable row level security;
alter table public.transactions enable row level security;
alter table public.rules enable row level security;
alter table public.settings enable row level security;
alter table public.device_tokens enable row level security;
alter table public.alerts_sent enable row level security;
alter table public.sync_runs enable row level security; -- no policies: backend only

create policy own_accounts on public.accounts for select using (user_id = auth.uid());
create policy own_categories on public.categories for all using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy own_txn_read on public.transactions for select using (user_id = auth.uid());
create policy own_txn_update on public.transactions for update using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy own_rules on public.rules for all using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy own_settings on public.settings for all using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy own_tokens on public.device_tokens for all using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy own_alerts on public.alerts_sent for select using (user_id = auth.uid());

-- The app may only change these columns on a transaction.
revoke update on public.transactions from authenticated;
grant update (category_id, category_locked, is_transfer, transfer_locked) on public.transactions to authenticated;

-- Seed the default categories and settings the first time you sign in.
create or replace function public.seed_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.settings (user_id) values (new.id) on conflict do nothing;
  insert into public.categories (user_id, id, name, emoji, color, weekly_budget, spread_monthly, sort, builtin) values
    (new.id, 'groceries', 'Groceries', '🛒', '#0F6E64', null, false, 0, true),
    (new.id, 'eating_out', 'Eating out', '🍜', '#D97706', null, false, 1, true),
    (new.id, 'transport', 'Transport', '🚆', '#2563EB', null, false, 2, true),
    (new.id, 'bills', 'Bills', '🧾', '#7C3AED', null, true, 3, true),
    (new.id, 'subscriptions', 'Subscriptions', '🔁', '#DB2777', null, true, 4, true),
    (new.id, 'entertainment', 'Entertainment', '🎟️', '#0891B2', null, false, 5, true),
    (new.id, 'health', 'Health', '💊', '#16A34A', null, false, 6, true),
    (new.id, 'shopping', 'Shopping', '🛍️', '#9333EA', null, false, 7, true),
    (new.id, 'other', 'Other', '📦', '#64748B', null, false, 8, true)
  on conflict do nothing;
  return new;
end $$;

create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.seed_new_user();
