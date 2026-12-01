# Brewery Amenities Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Breweries confirm amenity facts (Google pre-ticks), shown on profiles, region/city cards and JSON-LD.

**Architecture:** Three `members` columns written only through a security-definer RPC that confirms for
the brewery's own people and stores suggestions for Guild admins; a pure amenities module maps keys,
labels and Google fields; an instant-save card on the shared "Basics & hours" screen; display reads
the public `amenities` column.

**Tech Stack:** Supabase (SQL migration, RPC), TanStack Start, vitest.

**Spec:** `docs/superpowers/specs/2026-12-01-brewery-amenities-design.md`

## Global Constraints

- Keys and labels exactly: dogs "Dog-friendly", kids "Family-friendly", patio "Outdoor patio", live_music "Live music", beer_to_go "Beer to go", accessible "Wheelchair accessible", food_trucks "Food trucks often", games "Games & trivia", na_options "Non-alcoholic options", event_space "Private event space"; plus "Kitchen" from `has_kitchen`.
- Google pre-ticks only: allowsDogs→dogs, goodForChildren→kids, outdoorSeating→patio, liveMusic→live_music, accessibilityOptions.wheelchairAccessibleEntrance→accessible.
- Public = `amenities` only. `amenity_suggestions` and `amenities_confirmed_at` never granted to anon.
- Confirm = caller's `member_role` in (owner, co_owner, editor). A Guild admin (incl. Edit as them) only writes `amenity_suggestions`. Producers only.
- No emails. Migration `db push` only with the owner's go (dry run first, from the staging checkout). US spelling.
- Ship on a branch off origin/main; Member Guide HTML + PDFs updated before live.

## Review Focus

1. A Guild admin impersonating a brewery saves the card: nothing becomes public; suggestions change.
2. A brewery saves with every box unticked: confirmed (no labels), and the card no longer shows "Google suggests".
3. An unknown key sent to the RPC is rejected, not stored.
4. Anon can read `amenities` but not `amenity_suggestions` (column grants).
5. A mobile member or Affiliate Member never sees the card and the RPC refuses them.

---

### Task 1: Amenities module and Google mapping

**Files:** Create `src/lib/members/amenities.ts` (+ test); Modify `src/lib/google/places-client.server.ts` (DETAILS_FIELD_MASK adds `allowsDogs,goodForChildren,outdoorSeating,liveMusic,accessibilityOptions`), `src/lib/google/place-profile.ts` (GooglePlaceDetails gains those optional fields) and the field-mask test.

**Produces:** `AMENITIES: ReadonlyArray<{ key: AmenityKey; label: string }>` (table order); `type AmenityKey`; `isAmenityKey(x: unknown): x is AmenityKey`; `cleanAmenities(keys: unknown): AmenityKey[]` (known keys only, de-duplicated, table order); `amenitiesFromGoogle(place: GooglePlaceDetails): AmenityKey[]`; `amenityLabels(keys: AmenityKey[], hasKitchen: boolean): string[]` ("Kitchen" first when on, then table order).

- [ ] Tests: mapping of each Google field (true only; false/missing → nothing), cleanAmenities drops unknown/duplicates and orders, labels incl. Kitchen. Run — FAIL. Implement. Run — PASS. Commit.

### Task 2: Migration and server functions

**Files:** Create `supabase/migrations/20261202100000_member_amenities.sql`; Create `src/lib/members/amenities.server.ts`; Modify `src/lib/supabase/types.ts` (MemberRow gains `amenities?: string[]`).

Migration: columns `amenities text[] not null default '{}'`, `amenity_suggestions text[] not null default '{}'`, `amenities_confirmed_at timestamptz`; check constraints that both arrays ⊆ the ten keys; `grant select (amenities) on public.members to anon, authenticated`; functions (security definer, search_path public, execute revoked from public/anon, granted to authenticated):
- `get_member_amenity_state(p_member_id uuid) returns jsonb` `{amenities, suggestions, confirmed_at, can_confirm}` for owner/co_owner/editor or Guild admin, else 42501.
- `save_member_amenities(p_member_id uuid, p_amenities text[]) returns text`: producer only (22023); unknown key → 22023; role in owner/co_owner/editor → set `amenities`, `amenities_confirmed_at = coalesce(amenities_confirmed_at, now())`, return 'confirmed'; else Guild admin → set `amenity_suggestions`, return 'suggested'; else 42501.

Server fns (`getMemberAmenityState({memberId})`, `saveMemberAmenities({memberId, amenities})` with `recordAuditLogIfImpersonating` like `setMemberHasKitchen`); add file to vite.config.ts import-protection excludes if routes import it.

- [ ] Write migration; `npx supabase db push --dry-run` from the staging checkout shows only this file — STOP for owner's go before the real push. Unit-test the server fn input cleaning via `cleanAmenities`. Commit.

### Task 3: The Amenities card

**Files:** Create `src/components/admin/AmenitiesCard.tsx` (+ test); Modify `src/components/admin/BasicsForm.tsx` (an `amenities?: ReactNode` slot rendered after hours), `src/components/portal/PortalSectionView.tsx` and `src/routes/admin.basics.tsx` (pass the card for producers).

Behavior: loads state; not confirmed + can_confirm → boxes pre-ticked from suggestions, note "Google suggests the ticked ones. Check them and save.", **Save** button; confirmed + can_confirm → each tick saves instantly; admin (can_confirm false) → note "Your ticks are suggestions. They go public when the brewery saves them." and a **Save suggestions** button. Errors revert and show the message.

- [ ] Render tests for the three states (renderToStaticMarkup with given state props), then implement, run, commit.

### Task 4: Public display

**Files:** Modify `src/components/profile/MemberProfileTemplate.tsx` (labels under the hours block), member profile loader (read `amenities`), `src/lib/seo/structured-data.ts` (`amenityFeature` list of `{ "@type": "LocationFeatureSpecification", name: label, value: true }` incl. Kitchen), `src/lib/breweries/brewery-page.ts` + `.server.ts` (card `amenities: string[]` labels), `src/components/breweries/BreweryPage.tsx`.

- [ ] Tests: JSON-LD amenityFeature (and absent when none); BreweryCard labels; BreweryPage renders labels; profile renders labels only when present. Implement, full suite, tsc, build, commit.

### Task 5: Google suggestions job

**Files:** Create `scripts/amenity-suggestions.mjs`: for each published producer with `google_place_id`, fetch details (field mask from Task 1), compute `amenitiesFromGoogle`, and write `amenity_suggestions` (service role) — **dry run by default** (prints per brewery), `--write` to save. Never touches `amenities`. Also: admin "Fill from Google" (`admin-fill.server.ts`) saves suggestions for a producer via the RPC.

- [ ] Dry run after the migration is pushed; show the owner; `--write` only with their go.

### Task 6: Member Guide, staging, live

- [ ] Member Guide: Amenities card in the producer guide's Basics & hours step (live version on the branch; staging version separately), rebuild PDFs, page counts checked.
- [ ] Final review, cherry-pick to staging, owner looks; live on the owner's word.
