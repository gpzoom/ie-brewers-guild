# Region and City Pages Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** "Breweries in {region/city}" pages, built live from published members, for beer fans and AI tools.

**Architecture:** One pure module decides which pages exist (`computeBreweryPages`); a server
function loads one page's data and a pure assembler shapes it; two routes render the index and a
page; phase-1 sitemap/llms builders list the pages. Built on a branch off origin/main.

**Tech Stack:** TanStack Start, Supabase (anon client), vitest.

**Spec:** `docs/superpowers/specs/2026-12-01-region-city-pages-design.md`

## Global Constraints

- Region names/slugs/cities exactly as the spec's table; "West Valley" (not Inland Empire West).
- Only `member_type = "producer"` counts; region and city pages need **2 or more** producer locations.
- A city page whose producer list equals its region's producer list is not created.
- Published members only (anon client + `status = 'published'`). No migrations, no emails. US spelling.
- "Open today" in the member's own `timezone`, via `src/lib/hours/open-now.ts`.
- Nested route gotcha: a page under `/breweries/…` with an index at `/breweries` uses `breweries_.$slug.tsx` (no Outlet in the index).

## Review Focus

1. A city spelled with different case or extra spaces ("riverside ", "RIVERSIDE") still matches its region and city page.
2. A region whose only producers sit in one city doesn't produce a twin city page (Redlands today).
3. A slug that isn't a showing page (below threshold, unknown, or a twin) returns the 404, not an empty page.
4. A brewery with no hours shows no open line; one with special (holiday) hours today uses them.
5. Hidden events never show; events show by their rescheduled date when rescheduled.

---

### Task 1: Which pages exist

**Files:** Create `src/lib/breweries/regions.ts`, `src/lib/breweries/regions.test.ts`

**Interfaces — Produces:**
- `type AreaMember = { slug: string; business_name: string; city: string | null; member_type: MemberType }` (SeoMember satisfies it)
- `REGIONS: ReadonlyArray<{ slug: string; name: string; heading: string; cities: string[] }>` — `heading` is "the Coachella Valley", "West Valley", "Riverside & Corona", "Orange County", "Redlands & San Bernardino", "the Mountains & High Desert", "the Temecula Valley".
- `citySlug(city: string): string`; `regionForCity(city: string | null): Region | null`
- `type BreweryPage = { kind: "region" | "city"; slug: string; name: string; heading: string; cities: string[]; producers: AreaMember[]; nearby: AreaMember[]; regionSlug: string | null }`
- `computeBreweryPages(members: AreaMember[]): BreweryPage[]` — regions first in table order, then cities alphabetically; producers sorted by name; `cities` = the member cities present (as written), sorted.

- [ ] **Step 1: Tests:** today's producers (fixture of the 29 cities/types from the spec's data) yield region slugs `west-valley, riverside-corona, coachella-valley, orange-county, redlands-san-bernardino, mountains-high-desert` and city slugs `irvine, norco, ontario, rancho-cucamonga, riverside` (no `redlands`); `temecula-valley` absent with 1 producer, present with 2; `citySlug("Chino Hills") === "chino-hills"`, `citySlug(" Rancho  Cucamonga ") === "rancho-cucamonga"`; `regionForCity("RIVERSIDE ")?.slug === "riverside-corona"`; Lake Havasu City in no page; mobile/allied never counted but listed in `nearby` of their region/city; no city slug equals any region slug.
- [ ] **Step 2:** `npx vitest run src/lib/breweries/regions.test.ts` — FAIL (module missing).
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run — PASS. Commit `feat(breweries): which region and city pages exist`.

### Task 2: Sitemap and llms.txt list the pages

**Files:** Modify `src/lib/seo/sitemap.ts`, `src/lib/seo/llms.ts` and their tests.

**Interfaces — Consumes:** `computeBreweryPages` (Task 1).

- [ ] **Step 1: Tests:** sitemap contains `/breweries` and `/breweries/west-valley` and `/breweries/riverside` for a fixture with 2 Riverside producers; not `/breweries/temecula-valley` with none. llms.txt has `## Breweries by region` with `- [Breweries in the Coachella Valley](…/breweries/coachella-valley): 4 breweries` style lines (count = producers), placed before `## Members by city`.
- [ ] **Step 2:** Run — FAIL. **Step 3:** Implement (builders call `computeBreweryPages(members)`). **Step 4:** Run — PASS. Commit `feat(seo): list region and city pages`.

### Task 3: One page's data

**Files:** Create `src/lib/breweries/brewery-page.ts` (pure), `src/lib/breweries/brewery-page.test.ts`, `src/lib/breweries/brewery-page.server.ts`

**Interfaces — Produces:**
- `type BreweryCard = { slug: string; name: string; city: string; logo: string | null; logoBackground: string | null; openLine: string | null; nextEvent: { title: string; when: string } | null }`
- `type BreweryEventItem = { id: string; title: string; when: string; memberName: string; memberSlug: string; startsAt: string }`
- `assembleBreweryPage(args: { page: BreweryPage; logos: Map<string, { logo: string | null; logoBackground: string | null }>; hoursBySlug: Map<string, { timezone: string; hours: WeekdayHours[]; specialHours: SpecialHoursDay[] }>; events: Array<EventRow & { memberSlug: string; memberName: string; timezone: string }>; now: Date }): { cards: BreweryCard[]; events: BreweryEventItem[] }`
- `getBreweryPageData({ data: { slug } })` server fn → `{ page: BreweryPage; cards; events; nearby: Array<{ slug; name; city; type: "Mobile member" | "Affiliate Member" }>; otherRegions: Array<{ slug; heading }>; region: { slug; heading } | null; siteOrigin: string }`; throws `notFound()` when no showing page has that slug. `getBreweryIndexData()` → `{ regions: BreweryPage[]; cities: BreweryPage[] }`.

- [ ] **Step 1: Tests (assembler):** open line "Open today 12–9 pm" / "Closed today" / null with no hours; special hours today override weekly; event list = next 14 days, hidden dropped, rescheduled uses `overlay_starts_at`, canceled left out, sorted by start, max 12; each card's `nextEvent` is its soonest; times formatted in the member's timezone.
- [ ] **Step 2:** Run — FAIL. **Step 3:** Implement assembler; server fn uses `loadDirectory` (anon) for members/logos, `hours`/`special_hours` for the page's producers, `events` (`kind = 'event'`, not hidden via `loadHiddenEventIds`/`withoutHidden`, window now..+14 days incl. overlay dates). Origin from `getRequest()`. **Step 4:** Run — PASS. Commit `feat(breweries): region and city page data`.

### Task 4: The pages

**Files:** Create `src/routes/breweries.tsx` (index), `src/routes/breweries_.$slug.tsx`, `src/components/breweries/BreweryPage.tsx`, `src/components/breweries/BreweryIndex.tsx`; Modify `src/lib/seo/structured-data.ts` (+ test) to add `breweryListJsonLd(args: { origin: string; page: BreweryPage; url: string }): Record<string, unknown>[]` (ItemList of producers with profile URLs + BreadcrumbList Home › Breweries › {name}).

- [ ] **Step 1: Tests:** `breweryListJsonLd` → ItemList `numberOfItems` = producers, `itemListElement[i]` `{ "@type": "ListItem", position: i+1, url: origin/members/slug, name }`; BreadcrumbList 3 items. Render test (renderToStaticMarkup like EventsModule.test.ts) of `BreweryPage`: heading "Breweries in the Coachella Valley", summary "4 independent Guild breweries in Cathedral City, Indio, Palm Springs and Thousand Palms.", each card links `/members/{slug}`, "Also nearby" only when nearby non-empty, region link on a city page.
- [ ] **Step 2:** Run — FAIL. **Step 3:** Implement. Look: the member directory's tokens (bg-canvas card on dark chrome, MemberCardV2's logo tile and type sizes); head: title "Breweries in {heading} — Inland Southern California Brewers Guild", description = summary sentence, canonical, og tags, the JSON-LD via `"script:ld+json"` entries written as literals (see index.tsx's typing note). **Step 4:** `npx vitest run`, `npx tsc --noEmit -p .`, `npm run build` — all pass. Commit `feat(breweries): region and city pages`.

### Task 5: Link from the directory, check on staging

**Files:** Modify `src/components/site/members-v2/MembersV2Page.tsx` (a small "Browse by region →" link to `/breweries` near the heading).

- [ ] Add link; render test asserts `href="/breweries"`. Build, commit `feat(members): browse by region link`.
- [ ] Cherry-pick to staging (routeTree.gen.ts conflicts: take staging's, rebuild), push, and check on staging: `/breweries`, `/breweries/west-valley`, `/breweries/riverside` render with cards; `/breweries/redlands` and `/breweries/temecula-valley` are 404; sitemap lists the pages.
