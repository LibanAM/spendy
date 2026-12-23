-- What you chose by hand on a pending payment (its category, that it's a transfer,
-- spreading it over months), kept until its final version arrives. The bank gives a
-- cleared payment a new id that nothing links to the pending one, so the sync puts
-- choices here when a pending payment leaves the bank's list and moves them to the
-- payment that matches. A row goes once it has been moved, or after 10 days.
create table public.pending_choices (
  id uuid primary key,                    -- the pending payment's Endute id
  user_id uuid not null references auth.users on delete cascade,
  account_id uuid not null references public.accounts on delete cascade,
  booking_date date not null,
  amount numeric(15,2) not null,
  description text not null,
  counterparty text,
  merchant_name text,
  category_id text not null,
  category_locked boolean not null,
  is_transfer boolean not null,
  transfer_locked boolean not null,
  spread_months smallint,
  gone_at timestamptz not null default now()
);

alter table public.pending_choices enable row level security; -- no policies: backend only
