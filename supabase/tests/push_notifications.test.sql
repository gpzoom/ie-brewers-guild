-- Phone notifications (20261210100000_push_notifications.sql):
-- push_subscriptions (one row per device that turned notifications on, per
-- site), broadcast_reads (which Guild announcements a person has opened) and
-- the new broadcast_emails / broadcast_draft columns. A member reads, adds and
-- removes only their own devices and read marks. Runs inside one transaction
-- that is rolled back.
begin;
\ir _fixtures.psql

insert into _tap (line) select plan(17);

insert into auth.users (id, email, aud, role) values
  ('f0000000-0000-4000-8000-000000000007', 'pgtap-super@example.test', 'authenticated', 'authenticated');
insert into public.profiles (id, is_guild_admin, is_super_admin)
values ('f0000000-0000-4000-8000-000000000007', true, true);

-- B (f0..05) has a device and an announcement read mark (seeded as postgres).
-- A (f0..01) has a device too: devices are only ever added by the Worker's
-- service key, after it checks the push address.
insert into public.push_subscriptions (user_id, site, endpoint, p256dh, auth)
values ('f0000000-0000-4000-8000-000000000005', 'live', 'https://fcm.googleapis.com/fcm/send/pgtap-b', 'k', 'a'),
       ('f0000000-0000-4000-8000-000000000001', 'live', 'https://fcm.googleapis.com/fcm/send/pgtap-a', 'k', 'a');
insert into public.broadcast_emails (id, sent_by_user_id, subject, body_html, audience_type, recipient_count)
values ('f5000000-0000-4000-8000-000000000001', 'f0000000-0000-4000-8000-000000000007', 'pgTAP', '<p>hi</p>', 'all', 0);
insert into public.broadcast_reads (user_id, broadcast_id)
values ('f0000000-0000-4000-8000-000000000005', 'f5000000-0000-4000-8000-000000000001');

-- Shape
insert into _tap (line) select throws_ok(
  $q$ insert into public.push_subscriptions (user_id, site, endpoint, p256dh, auth)
      values ('f0000000-0000-4000-8000-000000000001', 'other', 'https://fcm.googleapis.com/x1', 'k', 'a') $q$,
  '23514', null, 'push_subscriptions: site must be live or staging');
insert into _tap (line) select throws_ok(
  $q$ insert into public.push_subscriptions (user_id, site, endpoint, p256dh, auth)
      values ('f0000000-0000-4000-8000-000000000001', 'live', 'https://fcm.googleapis.com/fcm/send/pgtap-b', 'k', 'a') $q$,
  '23505', null, 'push_subscriptions: an endpoint is stored once');
insert into _tap (line) select lives_ok(
  $q$ insert into public.broadcast_emails (sent_by_user_id, subject, body_html, audience_type, recipient_count, status, site, send_as, scheduled_for, sent_by_cron)
      values ('f0000000-0000-4000-8000-000000000007', 's', 'b', 'draft', 0, 'scheduled', 'staging', 'push', now() + interval '1 hour', true) $q$,
  'broadcast_emails: scheduled, draft audience, push accepted');
insert into _tap (line) select lives_ok(
  $q$ insert into public.broadcast_emails (sent_by_user_id, subject, body_html, audience_type, recipient_count, status)
      values ('f0000000-0000-4000-8000-000000000007', 's', 'b', 'all', 0, 'canceled') $q$,
  'broadcast_emails: canceled accepted');
insert into _tap (line) select throws_ok(
  $q$ insert into public.broadcast_emails (sent_by_user_id, subject, body_html, audience_type, recipient_count, send_as)
      values ('f0000000-0000-4000-8000-000000000007', 's', 'b', 'all', 0, 'sms') $q$,
  '23514', null, 'broadcast_emails: send_as sms rejected');
insert into _tap (line) select throws_ok(
  $q$ insert into public.broadcast_emails (sent_by_user_id, subject, body_html, audience_type, recipient_count, site)
      values ('f0000000-0000-4000-8000-000000000007', 's', 'b', 'all', 0, 'other') $q$,
  '23514', null, 'broadcast_emails: site must be live or staging');
insert into _tap (line) select is(
  (select (send_as, push_sent, push_failed, sent_by_cron)::text from public.broadcast_emails
    where id = 'f5000000-0000-4000-8000-000000000001'),
  '(email,0,0,f)', 'broadcast_emails: new columns default to email, no pushes');
insert into _tap (line) select lives_ok(
  $q$ insert into public.broadcast_draft (audience_type, send_as, push_title, push_body) values ('draft', 'both', 't', 'b')
      on conflict (id) do update set audience_type = 'draft', send_as = 'both', push_title = 't', push_body = 'b' $q$,
  'broadcast_draft: draft audience and push fields accepted');

-- A (f0..01) as a signed-in member.
set local role authenticated;
set local request.jwt.claims = '{"sub":"f0000000-0000-4000-8000-000000000001","role":"authenticated"}';
insert into _tap (line) select throws_ok(
  $q$ insert into public.push_subscriptions (user_id, site, endpoint, p256dh, auth, device_label)
      values ('f0000000-0000-4000-8000-000000000001', 'live', 'https://attacker.example/pgtap-a3', 'k', 'a', 'iPhone · Chrome') $q$,
  '42501', null, 'A: cannot add a device directly (only through the site)');
insert into _tap (line) select throws_ok(
  $q$ insert into public.push_subscriptions (user_id, site, endpoint, p256dh, auth)
      values ('f0000000-0000-4000-8000-000000000005', 'live', 'https://fcm.googleapis.com/fcm/send/pgtap-a2', 'k', 'a') $q$,
  '42501', null, 'A: cannot add a device for B');
insert into _tap (line) select is((select count(*)::int from public.push_subscriptions), 1, 'A: sees only A''s device');
delete from public.push_subscriptions where endpoint = 'https://fcm.googleapis.com/fcm/send/pgtap-b';
delete from public.push_subscriptions where endpoint = 'https://fcm.googleapis.com/fcm/send/pgtap-a';
insert into _tap (line) select is((select count(*)::int from public.push_subscriptions), 0, 'A: deletes A''s own device');
insert into _tap (line) select pass('A: deleting B''s device ran without error (checked below as postgres)');
insert into _tap (line) select lives_ok(
  $q$ insert into public.broadcast_reads (user_id, broadcast_id)
      values ('f0000000-0000-4000-8000-000000000001', 'f5000000-0000-4000-8000-000000000001') $q$,
  'A: marks an announcement read');
insert into _tap (line) select throws_ok(
  $q$ insert into public.broadcast_reads (user_id, broadcast_id)
      values ('f0000000-0000-4000-8000-000000000006', 'f5000000-0000-4000-8000-000000000001') $q$,
  '42501', null, 'A: cannot mark one read for someone else');
insert into _tap (line) select is((select count(*)::int from public.broadcast_reads), 1, 'A: sees only A''s read marks');

reset role;
insert into _tap (line) select is(
  (select count(*)::int from public.push_subscriptions where endpoint = 'https://fcm.googleapis.com/fcm/send/pgtap-b'), 1,
  'B''s device is still there');

insert into _tap (line) select * from finish();
select line as tap from _tap order by n;
rollback;
