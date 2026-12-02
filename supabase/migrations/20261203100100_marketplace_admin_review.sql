-- Guild admins can approve or decline any listing, whatever its member's
-- status (owner, 2026-12-01: decline a suspended member's listing, approve it
-- again once their dues are paid). The Producers' own update policy only
-- covers draft and published members, so this is a separate policy.
create policy "marketplace_listings: guild admins change any"
  on public.marketplace_listings for update to authenticated
  using (public.is_guild_admin()) with check (public.is_guild_admin());
