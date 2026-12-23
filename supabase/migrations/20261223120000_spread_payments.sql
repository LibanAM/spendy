-- Spreading one big payment, like yearly insurance, over several months.
-- The payment itself never changes. This is only how many months to count it
-- over, starting with the month it was paid; empty means it isn't spread.
alter table public.transactions
  add column spread_months smallint check (spread_months between 2 and 60);

-- The app may set it, alongside the columns it can already change.
grant update (spread_months) on public.transactions to authenticated;
