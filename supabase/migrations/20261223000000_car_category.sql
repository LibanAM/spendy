-- A built-in Car category (petrol, car insurance, MOT, parking and so on), placed
-- right after Transport. Anyone who already has a category called "car" keeps theirs.
-- Make room after Transport, then add Car there (no budget until you set one).
with needs_car as (
  select c.user_id, c.sort
  from public.categories c
  where c.id = 'transport'
    and not exists (select 1 from public.categories x where x.user_id = c.user_id and x.id = 'car')
), shifted as (
  update public.categories c set sort = c.sort + 1
  from needs_car n
  where c.user_id = n.user_id and c.sort > n.sort
  returning c.user_id
)
insert into public.categories (user_id, id, name, emoji, color, monthly_budget, spread_monthly, sort, builtin)
select user_id, 'car', 'Car', '🚗', '#E89C9C', null, false, sort + 1, true
from needs_car;

-- New sign-ins get Car too.
create or replace function public.seed_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.settings (user_id) values (new.id) on conflict do nothing;
  insert into public.categories (user_id, id, name, emoji, color, monthly_budget, spread_monthly, sort, builtin) values
    (new.id, 'groceries', 'Groceries', '🛒', '#7CC4B2', null, false, 0, true),
    (new.id, 'eating_out', 'Eating Out', '🍽️', '#F4A77E', null, false, 1, true),
    (new.id, 'transport', 'Transport', '🚌', '#8EB4E8', null, false, 2, true),
    (new.id, 'car', 'Car', '🚗', '#E89C9C', null, false, 3, true),
    (new.id, 'bills', 'Bills', '💡', '#B3A6E0', null, true, 4, true),
    (new.id, 'subscriptions', 'Subscriptions', '📺', '#D2A98C', null, true, 5, true),
    (new.id, 'entertainment', 'Entertainment', '🎬', '#EBA0C6', null, false, 6, true),
    (new.id, 'health', 'Health', '💊', '#B7D87C', null, false, 7, true),
    (new.id, 'shopping', 'Shopping', '🛍️', '#EBCB6E', null, false, 8, true),
    (new.id, 'other', 'Other', '📦', '#B5BAC2', null, false, 9, true)
  on conflict do nothing;
  return new;
end $$;
