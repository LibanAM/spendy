-- How far back each account's history has been fully saved. The sync reads older
-- payments in steps, newest first, and moves this date back after each step, so an
-- interrupted run carries on from where it stopped and never leaves a gap.
alter table public.accounts add column if not exists history_from date;
