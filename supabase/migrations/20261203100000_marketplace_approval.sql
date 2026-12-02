-- Marketplace approval (owner, 2026-12-01): a Guild admin approves each new
-- or changed listing before other Producers see it. Decline (with an
-- optional note) sends it back for the Producer to fix or delete. Renew and
-- Close don't change what the ad says, so they keep its state.

-- Listings already up stay up: backfill approved, then new rows wait.
alter table public.marketplace_listings
  add column review_status text not null default 'approved'
    check (review_status in ('pending', 'approved', 'declined')),
  add column review_note text check (review_note is null or length(review_note) <= 300),
  add column reviewed_at timestamptz;
alter table public.marketplace_listings alter column review_status set default 'pending';

create index marketplace_listings_pending_idx on public.marketplace_listings (posted_at)
  where review_status = 'pending';

-- As before (server's dates, member can't move, photos in the member's own
-- folder), plus the review rules. A Guild admin sets review fields; a
-- signed-in member never can, and any content change of theirs goes back to
-- pending; the one exception is sending a declined listing back. No
-- signed-in user at all (the server's service key) is trusted with what it
-- writes -- visitors never reach this trigger, because every listing policy
-- is for signed-in users only. Keep it that way: a function open to
-- visitors that writes listings would get the trusted path.
create or replace function public.marketplace_listings_guard()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $$
declare
  v_path text;
  v_admin boolean := auth.uid() is not null and public.is_guild_admin();
  v_member boolean := auth.uid() is not null and not public.is_guild_admin();
begin
  if tg_op = 'INSERT' then
    new.created_at := now();
    new.posted_at := now();
    new.expires_at := now() + interval '60 days';
    if v_admin then
      new.review_status := 'approved';
      new.reviewed_at := now();
      new.review_note := null;
    elsif v_member then
      new.review_status := 'pending';
      new.reviewed_at := null;
      new.review_note := null;
    end if;
  else
    new.member_id := old.member_id;
    new.created_at := old.created_at;
    if new.posted_at is distinct from old.posted_at or new.expires_at is distinct from old.expires_at then
      new.posted_at := now();
      new.expires_at := now() + interval '60 days';
    end if;
    if v_member then
      -- The one move a member may make: send a declined listing back
      -- (Save, even with nothing changed).
      if old.review_status = 'declined' and new.review_status = 'pending' then
        new.review_note := null;
        new.reviewed_at := null;
      else
        new.review_status := old.review_status;
        new.review_note := old.review_note;
        new.reviewed_at := old.reviewed_at;
      end if;
      if (new.kind, new.category_id, new.title, new.description, new.condition, new.price_cents, new.price_unit,
          new.negotiable, new.location_text, new.contact_name, new.contact_email, new.contact_phone, new.photo_paths)
         is distinct from
         (old.kind, old.category_id, old.title, old.description, old.condition, old.price_cents, old.price_unit,
          old.negotiable, old.location_text, old.contact_name, old.contact_email, old.contact_phone, old.photo_paths)
      then
        new.review_status := 'pending';
        new.review_note := null;
        new.reviewed_at := null;
      end if;
    end if;
  end if;
  foreach v_path in array new.photo_paths loop
    if v_path is null or v_path !~ ('^' || new.member_id::text || '/[A-Za-z0-9._-]+$') then
      raise exception 'A photo must belong to the member posting it.' using errcode = '23514';
    end if;
  end loop;
  return new;
end;
$$;

-- Other Producers see approved listings only; owners still see their own
-- in every state ("full editors read their own").
drop policy "marketplace_listings: producers read open listings" on public.marketplace_listings;
create policy "marketplace_listings: producers read open listings"
  on public.marketplace_listings for select to authenticated
  using (
    status = 'open'
    and review_status = 'approved'
    and expires_at > now()
    and public.can_use_marketplace()
    and exists (
      select 1 from public.members m
      where m.id = marketplace_listings.member_id
        and m.member_type = 'producer' and m.status = 'published'
    )
  );
