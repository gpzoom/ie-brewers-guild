-- Brewery amenities (owner, 2026-12-01; docs/superpowers/specs/2026-12-01-brewery-amenities-design.md).
-- Breweries tick what they offer; Google pre-ticks what it knows; nothing is
-- public until someone from the brewery saves. A Guild admin (incl. Edit as
-- them) only suggests. Not drafted: it saves straight away, like has_kitchen.
--
--   amenities              the confirmed, public set
--   amenity_suggestions    Google's (or a Guild admin's) pre-ticks, never public
--   amenities_confirmed_at first save by the brewery; null = not confirmed yet

alter table public.members
  add column amenities text[] not null default '{}',
  add column amenity_suggestions text[] not null default '{}',
  add column amenities_confirmed_at timestamptz;

alter table public.members
  add constraint members_amenities_known check (
    amenities <@ array['dogs','kids','patio','live_music','beer_to_go','accessible','food_trucks','games','na_options','event_space']::text[]
  ),
  add constraint members_amenity_suggestions_known check (
    amenity_suggestions <@ array['dogs','kids','patio','live_music','beer_to_go','accessible','food_trucks','games','na_options','event_space']::text[]
  );

-- Visitors read the confirmed set on the profile, like has_kitchen. The
-- suggestions and the confirmed date are read only through the function below.
grant select (amenities) on public.members to anon, authenticated;

create or replace function public.get_member_amenity_state(p_member_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_role text := public.member_role(p_member_id);
  v_row record;
begin
  if not (coalesce(v_role in ('owner', 'co_owner', 'editor'), false) or public.is_guild_admin()) then
    raise exception 'Only the brewery or a Guild admin can see this.' using errcode = '42501';
  end if;
  select amenities, amenity_suggestions, amenities_confirmed_at into v_row
  from public.members where id = p_member_id;
  if not found then
    raise exception 'Member not found.' using errcode = 'P0002';
  end if;
  return jsonb_build_object(
    'amenities', to_jsonb(v_row.amenities),
    'suggestions', to_jsonb(v_row.amenity_suggestions),
    'confirmed_at', v_row.amenities_confirmed_at,
    'can_confirm', coalesce(v_role in ('owner', 'co_owner', 'editor'), false)
  );
end;
$$;

create or replace function public.save_member_amenities(p_member_id uuid, p_amenities text[])
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_role text := public.member_role(p_member_id);
  v_type text;
  v_keys text[] := coalesce(p_amenities, '{}');
begin
  select member_type into v_type from public.members where id = p_member_id;
  if not found then
    raise exception 'Member not found.' using errcode = 'P0002';
  end if;
  if v_type <> 'producer' then
    raise exception 'Only breweries have amenities.' using errcode = '22023';
  end if;
  if not (v_keys <@ array['dogs','kids','patio','live_music','beer_to_go','accessible','food_trucks','games','na_options','event_space']::text[]) then
    raise exception 'Unknown amenity.' using errcode = '22023';
  end if;

  -- The brewery's own people confirm: the set goes public.
  if coalesce(v_role in ('owner', 'co_owner', 'editor'), false) then
    update public.members
      set amenities = v_keys,
          amenities_confirmed_at = coalesce(amenities_confirmed_at, now())
      where id = p_member_id;
    return 'confirmed';
  end if;

  -- A Guild admin (including Edit as them) only suggests (owner, 2026-12-01).
  if public.is_guild_admin() then
    update public.members set amenity_suggestions = v_keys where id = p_member_id;
    return 'suggested';
  end if;

  raise exception 'Only the brewery or a Guild admin can change this.' using errcode = '42501';
end;
$$;

revoke execute on function public.get_member_amenity_state(uuid) from public, anon;
revoke execute on function public.save_member_amenities(uuid, text[]) from public, anon;
grant execute on function public.get_member_amenity_state(uuid) to authenticated;
grant execute on function public.save_member_amenities(uuid, text[]) to authenticated;
