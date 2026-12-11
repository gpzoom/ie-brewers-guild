-- Admin activity alerts (docs/superpowers/specs/2026-12-11-admin-activity-alerts-design.md).
--
-- One row (singleton) remembering when the quarter-hour check last ran, when it
-- last alerted the owner, and which waiting items it had already seen. Only the
-- Worker reads and writes it with the service key, so RLS is on and there are
-- no policies.
create table public.admin_activity_alert_state (
  singleton boolean primary key default true check (singleton),
  last_checked_at timestamptz not null,
  last_alert_at timestamptz,
  seen_keys text[] not null default '{}'
);
alter table public.admin_activity_alert_state enable row level security;
