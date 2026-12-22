-- Bank reconnect reminders (22 Dec 2026).
--  1. accounts remember Endute's connection status and consent end date, so the
--     app can show "Not updating since ..." for a bank that has stopped.
--  2. A switch for the reminders (on by default).
--  3. A record of which reminder went out for which bank and renewal date, so
--     each is sent once. A bank that has stopped is reminded again every 3 days.

alter table public.accounts
  add column connection_status text,
  add column connection_expires_at timestamptz;

alter table public.settings add column notify_reconnect boolean not null default true;

create table public.bank_reminders_sent (
  user_id uuid not null references auth.users on delete cascade,
  institution text not null,
  cycle text not null,                    -- the renewal date this reminder was for
  stage text not null check (stage in ('d10','d3','d1','stopped')),
  last_sent_at timestamptz not null default now(),
  primary key (user_id, institution, cycle, stage)
);

alter table public.bank_reminders_sent enable row level security;
create policy own_bank_reminders on public.bank_reminders_sent for select using (user_id = auth.uid());
