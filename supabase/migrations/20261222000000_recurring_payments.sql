-- What you've said about repeating payments. The payments themselves are
-- spotted by the app from your transaction history; a row is only needed when
-- you switch one off, change how its amount is worked out, or add one by hand
-- (key "manual:<id>").
create table public.recurring_payments (
  user_id uuid not null references auth.users on delete cascade,
  key text not null,
  name text,
  category_id text,
  cadence text not null default 'monthly' check (cadence in ('weekly', 'monthly', 'yearly', 'once')),
  amount numeric(12,2),
  next_date date,
  enabled boolean not null default true,
  amount_mode text not null default 'average' check (amount_mode in ('average', 'last', 'fixed')),
  manual boolean not null default false,
  primary key (user_id, key)
);

alter table public.recurring_payments enable row level security;
create policy own_recurring on public.recurring_payments for all using (user_id = auth.uid()) with check (user_id = auth.uid());
