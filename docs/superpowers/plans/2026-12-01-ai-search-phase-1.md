# AI Search Phase 1 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Let AI answer engines (not trainers) find and understand every public page and member.

**Architecture:** Pure builder functions in `src/lib/seo/` (string in, string/object out, unit-tested),
called from three new server routes (`/robots.txt`, `/sitemap.xml`, `/llms.txt`) and from the `head`
of the member profile and homepage routes.

**Tech Stack:** TanStack Start file routes with `server.handlers.GET`, Supabase, vitest.

**Spec:** `docs/superpowers/specs/2026-12-01-ai-search-phase-1-design.md`

## Global Constraints

- Answer bots allowed; training bots disallowed: GPTBot, ClaudeBot, anthropic-ai, CCBot, Google-Extended, Applebot-Extended, meta-externalagent, Bytespider.
- `Content-Signal: search=yes, ai-input=yes, ai-train=no` in robots.txt.
- Nothing visible on the site changes. No migrations. No emails. US spelling in any text.
- Origin always comes from the request (`new URL(request.url).origin`), never hard-coded.
- JSON-LD only through the router's `"script:ld+json"` meta entry (it escapes `</script>`).
- Hours rows: `weekday` 0 = Sunday … 6 = Saturday; times like `"12:00"` or `"12:00:00"`.

## Review Focus

1. Staging (any host other than `iscbrewersguild.org` / `www.iscbrewersguild.org`) must serve `User-agent: *` + `Disallow: /` so the test site is never indexed.
2. A business name containing `&`, `<` or quotes must not break sitemap.xml (XML-escaped) or llms.txt (Markdown link text).
3. Only `status = 'published'` members appear in sitemap.xml and llms.txt (drafts and samples never leak).
4. A member with no hours, no coordinates, no links or no events emits valid JSON-LD with those keys left out, not empty arrays or `null`.
5. Hidden events (`is_hidden`) never appear in JSON-LD; a closed day never becomes an opening-hours entry.

---

### Task 1: robots.txt

**Files:**
- Create: `src/lib/seo/robots.ts`, `src/lib/seo/robots.test.ts`, `src/routes/robots[.]txt.ts`

**Interfaces:**
- Produces: `buildRobotsTxt(origin: string): string`; `isProductionOrigin(origin: string): boolean` (true only for `https://iscbrewersguild.org` and `https://www.iscbrewersguild.org`).

- [ ] **Step 1: Write the failing tests** in `robots.test.ts`:
  - production: contains `User-agent: GPTBot\nDisallow: /`, same for each training bot in Global Constraints; contains `User-agent: OAI-SearchBot`, `User-agent: PerplexityBot`, `User-agent: Claude-SearchBot`; contains `Content-Signal: search=yes, ai-input=yes, ai-train=no`; contains `Sitemap: https://iscbrewersguild.org/sitemap.xml`; contains `Disallow: /guild` and `Disallow: /portal`.
  - staging origin `https://staging.example.workers.dev`: output is exactly `User-agent: *\nDisallow: /\n`.
- [ ] **Step 2: Run** `npx vitest run src/lib/seo/robots.test.ts` — Expected: FAIL (module missing).
- [ ] **Step 3: Implement.** Private paths disallowed in every allowed group: `/guild`, `/portal`, `/admin`, `/api/`, `/auth`, `/card`, `/scanner`, `/signin`, `/s/`, `/t/`, `/p/`, `/send/`, `/visit/`, `/unsubscribe/`, `/maintenance`, `/survey-results`, `/members-1`, `/members-2`, `/join/finish`, `/trail/joined`. Allowed group: `User-agent: *` plus the named answer bots (Googlebot, Bingbot, OAI-SearchBot, ChatGPT-User, PerplexityBot, Perplexity-User, Claude-SearchBot, Claude-User, Applebot, DuckDuckBot) sharing one rule block. Route: `createFileRoute("/robots.txt")` with `server.handlers.GET` returning `text/plain; charset=utf-8`, `Cache-Control: public, max-age=3600`.
- [ ] **Step 4: Run** the test — Expected: PASS. Run `npm run build` — Expected: `✓ built`; `grep -r "robots.txt" src/routeTree.gen.ts` finds the route.
- [ ] **Step 5: Commit** `feat(seo): robots.txt for answer bots, no training`.

### Task 2: sitemap.xml

**Files:**
- Create: `src/lib/seo/sitemap.ts`, `src/lib/seo/sitemap.test.ts`, `src/lib/seo/published-members.server.ts`, `src/routes/sitemap[.]xml.ts`

**Interfaces:**
- Produces: `type SeoMember = { slug: string; business_name: string; city: string | null; member_type: MemberType; updated_at: string }`; `readPublishedMembers(): Promise<SeoMember[]>` (server-only, `getSupabaseServerClient`, `members` where `status = 'published'`, ordered by `business_name`); `buildSitemapXml(origin: string, members: SeoMember[]): string`; `PUBLIC_PAGES = ["/", "/about", "/members", "/events", "/trail", "/news", "/jobs", "/join", "/contact", "/privacy", "/terms"]`.

- [ ] **Step 1: Failing tests:** every PUBLIC_PAGES path appears as `<loc>{origin}{path}</loc>`; a member `{slug: "a-b", updated_at: "2026-11-30T10:00:00Z"}` gives `<loc>https://iscbrewersguild.org/members/a-b</loc>` and `<lastmod>2026-11-30</lastmod>`; a slug with `&` is written `&amp;`; output starts with `<?xml version="1.0" encoding="UTF-8"?>`.
- [ ] **Step 2: Run** `npx vitest run src/lib/seo/sitemap.test.ts` — Expected: FAIL.
- [ ] **Step 3: Implement** builder + reader + route (`application/xml; charset=utf-8`, 1-hour cache). On a database error the route returns 503, never a sitemap missing all members.
- [ ] **Step 4: Run** test — PASS; `npm run build` — `✓ built`.
- [ ] **Step 5: Commit** `feat(seo): live sitemap.xml`.

### Task 3: llms.txt

**Files:**
- Create: `src/lib/seo/llms.ts`, `src/lib/seo/llms.test.ts`, `src/routes/llms[.]txt.ts`

**Interfaces:**
- Consumes: `SeoMember`, `readPublishedMembers()` (Task 2).
- Produces: `buildLlmsTxt(origin: string, members: SeoMember[]): string`.

- [ ] **Step 1: Failing tests:** starts with `# Inland Southern California Brewers Guild`; has a `> ` summary line naming "independent craft breweries" and "Inland Southern California"; has `## Members by city`; members grouped under `### Riverside` etc. sorted by city then name; each line `- [Name](origin/members/slug): Brewery|Mobile member|Affiliate Member`; a name with `]` or `[` is escaped (`\]`); members with no city go under `### Other`; links to `/trail`, `/events`, `/members`, `/join`.
- [ ] **Step 2: Run** — FAIL.
- [ ] **Step 3: Implement** builder + route (`text/plain; charset=utf-8`, 1-hour cache, 503 on DB error). Type labels: producer → "Brewery", mobile → "Mobile member", allied → "Affiliate Member".
- [ ] **Step 4: Run** — PASS; build — `✓ built`.
- [ ] **Step 5: Commit** `feat(seo): llms.txt summary for AI tools`.

### Task 4: Structured data for profiles and homepage

**Files:**
- Create: `src/lib/seo/structured-data.ts`, `src/lib/seo/structured-data.test.ts`
- Modify: `src/routes/members_.$slug.tsx` (the `"script:ld+json"` entry in `head`), `src/routes/index.tsx` (`head`)

**Interfaces:**
- Produces: `memberJsonLd(args: { member: MemberRow; description: string; url: string; image: string | null; hours: HoursRow[]; links: MemberLinkRow[]; events: ProfileEvent[]; origin: string; now: Date }): Record<string, unknown>`; `guildJsonLd(origin: string): Record<string, unknown>[]` (Organization with `@id` `${origin}/#organization`, name, url, logo, `areaServed: "Inland Southern California"`, `sameAs` the Instagram and Facebook URLs in `src/components/site/Footer.tsx`; plus WebSite).

- [ ] **Step 1: Failing tests:**
  - producer → `@type: "Brewery"`, mobile → `"FoodEstablishment"`, allied → `"LocalBusiness"`.
  - `memberOf` = `{ "@id": "https://iscbrewersguild.org/#organization" }`.
  - latitude 33.98 / longitude -117.37 → `geo: { "@type": "GeoCoordinates", latitude: 33.98, longitude: -117.37 }`; null coordinates → no `geo` key.
  - hours `{weekday: 1, opens_at: "12:00:00", closes_at: "21:00", is_closed: false}` → `{ "@type": "OpeningHoursSpecification", dayOfWeek: "https://schema.org/Monday", opens: "12:00", closes: "21:00" }`; an `is_closed` row is left out; no open rows → no `openingHoursSpecification` key.
  - links of kind website / instagram / facebook → `sameAs` URLs; other kinds ignored; none → no `sameAs`.
  - events: hidden left out, past (shown start before `now`) left out, at most 10; canceled → `eventStatus: "https://schema.org/EventCancelled"`, postponed → `EventPostponed`, rescheduled → `EventRescheduled` with `startDate` = `overlay_starts_at`, else `EventScheduled`; `location` is a `Place` named `venue_name ?? member.business_name` with the city; no events → no `event` key.
  - `guildJsonLd` returns two objects, Organization first.
- [ ] **Step 2: Run** `npx vitest run src/lib/seo/structured-data.test.ts` — FAIL.
- [ ] **Step 3: Implement**, then in `members_.$slug.tsx` replace the inline LocalBusiness object with `memberJsonLd({...})` from loaderData (`hours`, `links`, `events`, `now`), keeping the comment about `"script:ld+json"` escaping. In `index.tsx` add one `"script:ld+json"` entry per `guildJsonLd(origin)` object; get the origin in the loader (`getHomepageData` or a sibling) from the request, not a constant.
- [ ] **Step 4: Run** all tests `npx vitest run` — all pass; `npm run build` — `✓ built`.
- [ ] **Step 5: Commit** `feat(seo): richer structured data for members and the Guild`.

### Task 5: Check on staging, owner steps

- [ ] Push staging; after deploy, fetch `/robots.txt` (expect `Disallow: /` on staging), `/sitemap.xml`, `/llms.txt` and one profile's JSON-LD; paste the profile JSON-LD into a schema validator only if offline-safe (no owner data leaves), otherwise check by eye.
- [ ] Write the owner's Cloudflare click-by-click steps (AI Crawl Control / Block AI bots / managed robots.txt) in the final message.
