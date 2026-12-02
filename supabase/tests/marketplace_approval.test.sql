-- Marketplace approval (20261203100000_marketplace_approval.sql): new and
-- changed listings wait for a Guild admin. Runs inside one transaction that
-- is rolled back.
begin;
\ir _fixtures.psql

insert into _tap (line) select plan(21);

insert into public.marketplace_categories (id, name) values
  ('f5000000-0000-4000-8000-000000000011', 'pgTAP approval category');

-- No signed-in user (server / service path): kept as given.
insert into public.marketplace_listings (id, member_id, kind, title, description, contact_email, review_status) values
  ('f6000000-0000-4000-8000-000000000019', 'f1000000-0000-4000-8000-000000000002', 'wanted', 'pgTAP server row', 'x', 'a@example.test', 'approved');
insert into _tap (line) select is(
  (select review_status from public.marketplace_listings where id = 'f6000000-0000-4000-8000-000000000019'), 'approved',
  'a write with no signed-in user keeps the given state');

set local role authenticated;

-- m1's owner posts.
set local request.jwt.claims = '{"sub":"f0000000-0000-4000-8000-000000000001","role":"authenticated"}';
insert into public.marketplace_listings (id, member_id, kind, category_id, title, description, contact_email, review_status) values
  ('f6000000-0000-4000-8000-000000000011', 'f1000000-0000-4000-8000-000000000001', 'equipment', 'f5000000-0000-4000-8000-000000000011', 'pgTAP kettle', 'A kettle', 'a@example.test', 'approved');
insert into _tap (line) select is(
  (select review_status from public.marketplace_listings where id = 'f6000000-0000-4000-8000-000000000011'), 'pending',
  'a Producer''s new listing waits, even if it asks to be approved');
update public.marketplace_listings set review_status = 'approved', review_note = 'x', reviewed_at = now()
  where id = 'f6000000-0000-4000-8000-000000000011';
insert into _tap (line) select is(
  (select review_status || '/' || coalesce(review_note, '-') from public.marketplace_listings where id = 'f6000000-0000-4000-8000-000000000011'),
  'pending/-', 'a Producer can''t approve its own listing');

-- Another Producer can't see it yet.
set local request.jwt.claims = '{"sub":"f0000000-0000-4000-8000-000000000005","role":"authenticated"}';
insert into _tap (line) select is(
  (select count(*)::int from public.marketplace_listings where id = 'f6000000-0000-4000-8000-000000000011'), 0,
  'other Producers don''t see a waiting listing');

-- A Guild admin posts and approves.
set local request.jwt.claims = '{"sub":"f0000000-0000-4000-8000-000000000004","role":"authenticated"}';
insert into public.marketplace_listings (id, member_id, kind, title, description, contact_email) values
  ('f6000000-0000-4000-8000-000000000012', 'f1000000-0000-4000-8000-000000000001', 'service', 'pgTAP admin post', 'x', 'a@example.test');
insert into _tap (line) select is(
  (select review_status from public.marketplace_listings where id = 'f6000000-0000-4000-8000-000000000012'), 'approved',
  'a Guild admin''s new listing is approved');
update public.marketplace_listings set review_status = 'approved', reviewed_at = now()
  where id = 'f6000000-0000-4000-8000-000000000011';

set local request.jwt.claims = '{"sub":"f0000000-0000-4000-8000-000000000005","role":"authenticated"}';
insert into _tap (line) select is(
  (select count(*)::int from public.marketplace_listings where id = 'f6000000-0000-4000-8000-000000000011'), 1,
  'once approved, other Producers see it');

-- The owner changes the title: back to waiting.
set local request.jwt.claims = '{"sub":"f0000000-0000-4000-8000-000000000001","role":"authenticated"}';
update public.marketplace_listings set title = 'pgTAP kettle (new)' where id = 'f6000000-0000-4000-8000-000000000011';
insert into _tap (line) select is(
  (select review_status from public.marketplace_listings where id = 'f6000000-0000-4000-8000-000000000011'), 'pending',
  'changing an approved listing sends it back for approval');
set local request.jwt.claims = '{"sub":"f0000000-0000-4000-8000-000000000005","role":"authenticated"}';
insert into _tap (line) select is(
  (select count(*)::int from public.marketplace_listings where id = 'f6000000-0000-4000-8000-000000000011'), 0,
  'and other Producers stop seeing it');

-- The admin declines with a note.
set local request.jwt.claims = '{"sub":"f0000000-0000-4000-8000-000000000004","role":"authenticated"}';
update public.marketplace_listings set review_status = 'declined', review_note = 'Fix the price', reviewed_at = now()
  where id = 'f6000000-0000-4000-8000-000000000011';

-- The owner renews, then closes: still declined, note kept.
set local request.jwt.claims = '{"sub":"f0000000-0000-4000-8000-000000000001","role":"authenticated"}';
update public.marketplace_listings set posted_at = now(), expires_at = now() where id = 'f6000000-0000-4000-8000-000000000011';
insert into _tap (line) select is(
  (select review_status || '/' || coalesce(review_note, '-') from public.marketplace_listings where id = 'f6000000-0000-4000-8000-000000000011'),
  'declined/Fix the price', 'Renew keeps a declined listing declined, with its note');
update public.marketplace_listings set status = 'closed' where id = 'f6000000-0000-4000-8000-000000000011';
insert into _tap (line) select is(
  (select review_status from public.marketplace_listings where id = 'f6000000-0000-4000-8000-000000000011'), 'declined',
  'Close keeps it declined');
update public.marketplace_listings set status = 'open' where id = 'f6000000-0000-4000-8000-000000000011';

-- The owner saves without changing anything: that sends it back too.
update public.marketplace_listings set review_status = 'pending' where id = 'f6000000-0000-4000-8000-000000000011';
insert into _tap (line) select is(
  (select review_status || '/' || coalesce(review_note, '-') from public.marketplace_listings where id = 'f6000000-0000-4000-8000-000000000011'),
  'pending/-', 'a Producer can send a declined listing back unchanged');
set local request.jwt.claims = '{"sub":"f0000000-0000-4000-8000-000000000004","role":"authenticated"}';
update public.marketplace_listings set review_status = 'declined', review_note = 'Fix the price', reviewed_at = now()
  where id = 'f6000000-0000-4000-8000-000000000011';
set local request.jwt.claims = '{"sub":"f0000000-0000-4000-8000-000000000001","role":"authenticated"}';

-- The owner fixes it: back to waiting, note cleared.
update public.marketplace_listings set description = 'A kettle, $500' where id = 'f6000000-0000-4000-8000-000000000011';
insert into _tap (line) select is(
  (select review_status || '/' || coalesce(review_note, '-') from public.marketplace_listings where id = 'f6000000-0000-4000-8000-000000000011'),
  'pending/-', 'fixing a declined listing sends it back, note cleared');
update public.marketplace_listings set photo_paths = array['f1000000-0000-4000-8000-000000000001/b.jpg']
  where id = 'f6000000-0000-4000-8000-000000000012';
insert into _tap (line) select is(
  (select review_status from public.marketplace_listings where id = 'f6000000-0000-4000-8000-000000000012'), 'pending',
  'changing the photos sends it back too');
update public.marketplace_listings set review_status = 'declined' where id = 'f6000000-0000-4000-8000-000000000012';
insert into _tap (line) select is(
  (select review_status from public.marketplace_listings where id = 'f6000000-0000-4000-8000-000000000012'), 'pending',
  'a Producer can''t decline a listing either');

-- The admin approves, then edits: stays approved.
set local request.jwt.claims = '{"sub":"f0000000-0000-4000-8000-000000000004","role":"authenticated"}';
update public.marketplace_listings set review_status = 'approved', review_note = null, reviewed_at = now()
  where id = 'f6000000-0000-4000-8000-000000000011';
update public.marketplace_listings set title = 'pgTAP kettle (admin)' where id = 'f6000000-0000-4000-8000-000000000011';
insert into _tap (line) select is(
  (select review_status from public.marketplace_listings where id = 'f6000000-0000-4000-8000-000000000011'), 'approved',
  'a Guild admin''s edit keeps it approved');
delete from public.marketplace_categories where id = 'f5000000-0000-4000-8000-000000000011';
insert into _tap (line) select is(
  (select review_status || '/' || coalesce(category_id::text, '-') from public.marketplace_listings where id = 'f6000000-0000-4000-8000-000000000011'),
  'approved/-', 'deleting its category keeps it approved');
insert into _tap (line) select throws_ok(
  $q$ update public.marketplace_listings set review_status = 'maybe' where id = 'f6000000-0000-4000-8000-000000000011' $q$,
  '23514', null, 'only the three states');
insert into _tap (line) select throws_ok(
  $q$ update public.marketplace_listings set review_note = repeat('x', 301) where id = 'f6000000-0000-4000-8000-000000000011' $q$,
  '23514', null, 'a note is at most 300 characters');

-- A suspended member's approved listing: the Guild can still decline it,
-- and approve it again later (20261203100100_marketplace_admin_review.sql).
reset role;
update public.members set status = 'suspended' where id = 'f1000000-0000-4000-8000-000000000002';
set local role authenticated;
set local request.jwt.claims = '{"sub":"f0000000-0000-4000-8000-000000000004","role":"authenticated"}';
update public.marketplace_listings set review_status = 'declined', review_note = 'Hidden until dues are paid', reviewed_at = now()
  where id = 'f6000000-0000-4000-8000-000000000019';
insert into _tap (line) select is(
  (select review_status from public.marketplace_listings where id = 'f6000000-0000-4000-8000-000000000019'), 'declined',
  'a Guild admin declines a suspended member''s listing');
update public.marketplace_listings set review_status = 'approved', review_note = null, reviewed_at = now()
  where id = 'f6000000-0000-4000-8000-000000000019';
insert into _tap (line) select is(
  (select review_status from public.marketplace_listings where id = 'f6000000-0000-4000-8000-000000000019'), 'approved',
  'and approves it again');
-- The suspended member's owner still can't change it.
set local request.jwt.claims = '{"sub":"f0000000-0000-4000-8000-000000000005","role":"authenticated"}';
update public.marketplace_listings set title = 'changed while suspended' where id = 'f6000000-0000-4000-8000-000000000019';
reset role;
insert into _tap (line) select is(
  (select title from public.marketplace_listings where id = 'f6000000-0000-4000-8000-000000000019'), 'pgTAP server row',
  'a suspended member still can''t change its listing');

insert into _tap (line) select * from finish();
select line as tap from _tap order by n;
rollback;
