-- Demo mode (23 Dec 2026). While it is on, the app shows made-up data, and the
-- sync job holds budget alerts and bank reconnect reminders instead of sending
-- them, so a real figure can't pop up while the app is being shown to friends.
alter table public.settings add column demo_mode boolean not null default false;
