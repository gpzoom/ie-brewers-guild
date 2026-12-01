# Brewery amenities ("dog-friendly", "patio", …)

AI search phase 3 (phase 1 robots/sitemap/JSON-LD and phase 2 region/city pages are live).
Owner request 2026-12-01.

## Intent
Beer fans ask AI tools and Google for "dog-friendly breweries near me", "brewery with live
music tonight", "brewery with food". Give every brewery a short, trustworthy set of amenity
facts that shows on its profile and in the data AI tools read, so those answers can name Guild
members. Audience: beer fans looking for where to drink.

## Goals
- Breweries (`member_type = producer`) can record which amenities they offer.
- Facts show on the public profile, on the region/city page cards, and in the profile's JSON-LD.
- Google pre-ticks what it knows; **nothing is public until the member confirms** (owner: A).
- One nudge email asks members to confirm (owner: "with the nudge email") — sent only with
  the owner's go after they've seen it on staging.

## Non-goals
- Amenities for mobile members and Affiliate Members.
- Filters on the region/city pages ("dog-friendly in West Valley") — a later step.
- Changing how hours, the kitchen switch, or "Fill from Google" for other fields work.

## Anti-goals
- A label showing publicly that the brewery never confirmed (e.g. a wrong "kids welcome").
- Any email going out from testing or bug fixing (standing owner rule); no email before the
  owner's explicit go.
- Making the portal feel like a chore: this must take a member about 30 seconds.

## Decisions (owner)
- Members fill them in; Google pre-ticks; public only after the member confirms (option A).
- A nudge email to members to confirm, owner sees it on staging first.

## The amenity list (Claude's proposal; owner approves with this doc)
| Key | Label on the profile | Google field that pre-ticks it |
|---|---|---|
| dogs | Dog-friendly | `allowsDogs` |
| kids | Family-friendly | `goodForChildren` |
| patio | Outdoor patio | `outdoorSeating` |
| live_music | Live music | `liveMusic` |
| beer_to_go | Beer to go | — |
| accessible | Wheelchair accessible | `accessibilityOptions.wheelchairAccessibleEntrance` |
| food_trucks | Food trucks often | — |
| games | Games & trivia | — |
| na_options | Non-alcoholic options | — |
| event_space | Private event space | — |

"Food on site" keeps coming from the existing **We have our own kitchen** switch (`has_kitchen`);
it also shows as a label ("Kitchen") and in the JSON-LD. It is not duplicated.

## Approaches
- **Instant-save checkboxes, like the kitchen switch (chosen):** a new "Amenities" card in the
  member portal saves each tick straight away; no draft/publish step. Amenities are low-risk
  facts, and the kitchen switch already set this pattern.
- Part of the draft/publish "Basics" section: rejected — needs changes to the database's draft
  validation and makes a 30-second task wait on Publish.

## Data
- `members.amenities text[]` — the confirmed, public set (keys from the table).
- `members.amenity_suggestions text[]` — Google's pre-ticks, never public.
- `members.amenities_confirmed_at timestamptz` — set the first time the member saves the card
  (even saving "none of these"); null means "not confirmed yet".
- A migration adds the columns (owner's go-ahead before `db push`; staging and live share the
  database, so columns go in before the code).

## Google suggestions
- Add the five Google fields to the Place Details request.
- One-time job (run by Claude after the owner's go) fills `amenity_suggestions` for every
  published brewery that has a `google_place_id`. "Fill from Google" for a new member fills
  them too. Suggestions never overwrite `amenities`.

## Member portal
- New "Amenities" card for breweries, near **We have our own kitchen**. Before confirming, the
  boxes start pre-ticked from `amenity_suggestions`, with a line: "Google suggests the ticked
  ones. Check them and save." A **Save** button confirms (sets `amenities` and
  `amenities_confirmed_at`); after that each tick saves instantly.
- Same card on the Guild's admin screen for that member ("Edit as them" opens /admin), so Guild
  admins can suggest amenities too (standing rule: editing features also land on /admin).
  Admin saves are suggestions only — see "Settled after the builder check".

## Public display
- Profile: a short row of labels under the opening hours block, only confirmed amenities
  (plus "Kitchen" when `has_kitchen`). Nothing shown when none.
- Region/city page cards: the same labels, small.
- JSON-LD: `amenityFeature` (`LocationFeatureSpecification`, `value: true`) per confirmed
  amenity; `servesCuisine`/`acceptsReservations` not used.

## Nudge email — DEFERRED (owner, 2026-12-01)
Not built in this project. The owner will send one comprehensive email once the AI-search work
is finished; the amenities ask goes into that email. Notes kept for it:
- To each published brewery's owner/co-owners with `amenities_confirmed_at` null, through the
  existing notifications system (respects the pause switch and dry run). Subject: "Add your
  brewery's amenities (30 seconds)"; lists Google's suggestions; button to the Amenities card.
- Built and shown on staging as a dry run; sent only after the owner's explicit go. One send,
  no automatic repeats.

## Member Guide
- Add the Amenities card to each brewery guide's schedule/profile step; rebuild the PDFs
  before live (standing rule).

## Constraints
- Ships to live without the Scan Pass (branch off origin/main). US spelling. No emails from
  testing. Migration needs the owner's go.

## Settled after the builder check
- **Admin saves are suggestions, not confirmation (owner, 2026-12-01: "no").** When a Guild
  admin saves the card — on /admin or while impersonating ("Edit as them") — the ticks are
  written to `amenity_suggestions` (replacing Google's), never to `amenities`, and
  `amenities_confirmed_at` stays as it was. Only the brewery's own owner/co-owners/editors
  (not an impersonating admin) can confirm. The card tells an admin: "Your ticks are
  suggestions. They go public when the brewery saves them."
- **Kitchen** shows whenever `has_kitchen` is on, confirmed amenities or not — it's already a
  member-set fact. *Claude's call.*
- **Live reads:** profile, region/city cards and JSON-LD read the `members` row per request
  (as `has_kitchen` does); no cache to refresh. *From the code.*
- **Writes and privacy:** a security-definer RPC like `set_member_has_kitchen` does the saving
  and the confirm/suggest split. `amenity_suggestions` is not readable by the public (column
  grants or a separate table, whichever the existing grants allow). *Claude's call.*
- **Beer to go has no Google pre-tick:** Google's `takeout` means food orders, not beer.
  *Claude's call.*
- **Nudge email:** a one-shot send (not a recurring "problem" notification) to the owner and
  co-owners of each published brewery not yet confirmed, respecting email opt-outs, the pause
  switch and dry run. Breweries without Google suggestions get the same email with "Tick what
  applies" instead of the suggestion list. *Claude's call.*
- **Ship path:** the usual live-only branch, cherry-picked to staging for review. *Existing
  workflow.*

## Left to the builder
Exact card layout; label styling; how the job is run (script vs server function); the email's
template details within the existing notifications system.
