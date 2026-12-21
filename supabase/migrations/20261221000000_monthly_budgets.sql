-- Spendy becomes a monthly tracker (21 Dec 2026).
--  1. Budgets are monthly. Existing weekly budgets convert at × 52 ÷ 12,
--     rounded to the pound (e.g. £70 a week becomes £303 a month).
--  2. Alerts are sent once per category, per level, per calendar month.
--  3. Built-in categories still in the first design's colours and icons move
--     to the pastel look. Anything you changed yourself is left alone.

alter table public.categories add column monthly_budget numeric(12,2);
update public.categories
  set monthly_budget = round(weekly_budget * 52 / 12)
  where weekly_budget is not null;
alter table public.categories drop column weekly_budget;

-- Weekly alert records don't apply to months; start the month afresh.
delete from public.alerts_sent;
alter table public.alerts_sent rename column week_start to period_start;
comment on column public.alerts_sent.period_start is 'First day of the calendar month the alert is for.';

update public.categories c set color = n.color, emoji = case when c.emoji = n.old_emoji then n.emoji else c.emoji end
from (values
  ('groceries',     '#0F6E64', '#7CC4B2', '🛒',  '🛒'),
  ('eating_out',    '#D97706', '#F4A77E', '🍜',  '🍽️'),
  ('transport',     '#2563EB', '#8EB4E8', '🚆',  '🚌'),
  ('bills',         '#7C3AED', '#B3A6E0', '🧾',  '💡'),
  ('subscriptions', '#DB2777', '#D2A98C', '🔁',  '📺'),
  ('entertainment', '#0891B2', '#EBA0C6', '🎟️', '🎬'),
  ('health',        '#16A34A', '#8ECDE6', '💊',  '💊'),
  ('shopping',      '#9333EA', '#EBCB6E', '🛍️', '🛍️'),
  ('other',         '#64748B', '#B5BAC2', '📦',  '📦')
) as n(id, old_color, color, old_emoji, emoji)
where c.builtin and c.id = n.id and c.color = n.old_color;

update public.categories set name = 'Eating Out' where builtin and id = 'eating_out' and name = 'Eating out';

-- New sign-ins get the pastel categories, with no budgets until you set them.
create or replace function public.seed_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.settings (user_id) values (new.id) on conflict do nothing;
  insert into public.categories (user_id, id, name, emoji, color, monthly_budget, spread_monthly, sort, builtin) values
    (new.id, 'groceries', 'Groceries', '🛒', '#7CC4B2', null, false, 0, true),
    (new.id, 'eating_out', 'Eating Out', '🍽️', '#F4A77E', null, false, 1, true),
    (new.id, 'transport', 'Transport', '🚌', '#8EB4E8', null, false, 2, true),
    (new.id, 'bills', 'Bills', '💡', '#B3A6E0', null, true, 3, true),
    (new.id, 'subscriptions', 'Subscriptions', '📺', '#D2A98C', null, true, 4, true),
    (new.id, 'entertainment', 'Entertainment', '🎬', '#EBA0C6', null, false, 5, true),
    (new.id, 'health', 'Health', '💊', '#8ECDE6', null, false, 6, true),
    (new.id, 'shopping', 'Shopping', '🛍️', '#EBCB6E', null, false, 7, true),
    (new.id, 'other', 'Other', '📦', '#B5BAC2', null, false, 8, true)
  on conflict do nothing;
  return new;
end $$;
