-- Shop logos. One row per shop website (e.g. tesco.com) saying whether we hold
-- its logo. The sync looks a shop up once, keeps the image in the public
-- "merchant-logos" storage bucket, and never asks again unless the answer was
-- "no logo" and a month has passed. The app only reads this table.
create table public.merchant_logos (
  domain text primary key,
  status text not null check (status in ('found', 'missing')),
  etag text,                          -- Logo.dev's version of the image, so a changed logo can be spotted
  checked_at timestamptz not null default now(),
  retry_after timestamptz             -- for 'missing': when to try again
);

alter table public.merchant_logos enable row level security;
-- Logos belong to shops, not to you, so any signed-in user may read them.
-- Only the sync (service role, which skips these rules) can write.
create policy read_logos on public.merchant_logos for select to authenticated using (true);

-- Logo images are the shops' public brand marks: a public bucket keeps the app simple.
insert into storage.buckets (id, name, public) values ('merchant-logos', 'merchant-logos', true)
on conflict (id) do nothing;

-- How sure Endute was that the website is the right shop (0 to 1). Weak guesses
-- don't get a logo, because a wrong logo is worse than none. Older rows have no score.
alter table public.transactions add column brand_confidence numeric(4,3);
