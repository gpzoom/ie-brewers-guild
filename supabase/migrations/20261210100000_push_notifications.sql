-- Phone notifications (docs/superpowers/specs/2026-12-09-push-notifications-design.md;
-- owner approved 2026-12-09).
--
-- push_subscriptions: one row per device that turned phone notifications on
-- in the Member Portal. Staging and live share this database but have their
-- own push keys, so every row records which site it was made on and each
-- site only ever sends to its own rows. A member adds and removes only their
-- own devices (through their own session); the Worker reads and prunes with
-- the service key.
create table public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  site text not null check (site in ('live', 'staging')),
  endpoint text not null unique,
  p256dh text not null,
  auth text not null,
  -- "iPhone · Chrome", so a member can tell their devices apart.
  device_label text not null default '',
  created_at timestamptz not null default now(),
  last_used_at timestamptz
);
create index push_subscriptions_site_user_idx on public.push_subscriptions (site, user_id);
alter table public.push_subscriptions enable row level security;

create policy "push_subscriptions: read own"
  on public.push_subscriptions for select
  to authenticated
  using (user_id = auth.uid());
create policy "push_subscriptions: add own"
  on public.push_subscriptions for insert
  to authenticated
  with check (user_id = auth.uid());
create policy "push_subscriptions: remove own"
  on public.push_subscriptions for delete
  to authenticated
  using (user_id = auth.uid());

-- broadcast_reads: which Guild announcements (broadcast_emails rows) a person
-- has opened in the portal's Notifications, for the unread count.
create table public.broadcast_reads (
  user_id uuid not null references auth.users (id) on delete cascade,
  broadcast_id uuid not null references public.broadcast_emails (id) on delete cascade,
  read_at timestamptz not null default now(),
  primary key (user_id, broadcast_id)
);
alter table public.broadcast_reads enable row level security;

create policy "broadcast_reads: read own"
  on public.broadcast_reads for select
  to authenticated
  using (user_id = auth.uid());
create policy "broadcast_reads: add own"
  on public.broadcast_reads for insert
  to authenticated
  with check (user_id = auth.uid());

-- broadcast_emails: a broadcast can now go out as email, push or both, now or
-- at a scheduled time (sent by the 15-minute cron of the site it was made on).
alter table public.broadcast_emails
  -- The site it was sent from; null = sent before phone notifications
  -- launched (never listed in the portal's Notifications).
  add column site text check (site in ('live', 'staging')),
  add column send_as text not null default 'email' check (send_as in ('email', 'push', 'both')),
  add column push_title text,
  add column push_body text,
  add column scheduled_for timestamptz,
  add column sent_by_cron boolean not null default false,
  add column push_sent integer not null default 0,
  add column push_failed integer not null default 0,
  -- The businesses the audience matched when the send started: who sees it
  -- in the portal.
  add column audience_member_ids uuid[];

alter table public.broadcast_emails drop constraint broadcast_emails_status_check;
alter table public.broadcast_emails add constraint broadcast_emails_status_check
  check (status in ('scheduled', 'sending', 'sent', 'failed', 'canceled'));
alter table public.broadcast_emails drop constraint broadcast_emails_audience_type_check;
alter table public.broadcast_emails add constraint broadcast_emails_audience_type_check
  check (audience_type in ('all', 'type_or_category', 'members', 'draft'));

create index broadcast_emails_site_status_idx on public.broadcast_emails (site, status, scheduled_for);

alter table public.broadcast_draft
  add column send_as text not null default 'email' check (send_as in ('email', 'push', 'both')),
  add column push_title text not null default '',
  add column push_body text not null default '';
alter table public.broadcast_draft drop constraint broadcast_draft_audience_type_check;
alter table public.broadcast_draft add constraint broadcast_draft_audience_type_check
  check (audience_type in ('all', 'type_or_category', 'members', 'draft'));
