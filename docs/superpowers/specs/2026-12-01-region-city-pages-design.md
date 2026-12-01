# Region and city pages ("Breweries in …")

AI search phase 2 (phase 1: `2026-12-01-ai-search-phase-1-design.md`, live). Owner request
2026-12-01.

## Intent
Beer fans ask AI tools and Google "breweries in Riverside" or "breweries in the Coachella
Valley". Give them a page that answers exactly that, so the Guild's members get named and
linked. Audience: beer fans looking for where to drink.

## Goals
- One page per **region**, and one page per **city** that has **2 or more breweries**.
- Each page lists the Guild breweries there, with what a beer fan needs to pick one (where,
  open today, what's on soon), and links to each profile.
- Pages build themselves from the member list: a member joining, leaving or moving changes
  the pages with no code change (unless a brand-new town isn't in any region yet).
- AI tools and search engines can find and read them (sitemap, llms.txt, structured data).

## Non-goals
- An editor screen for regions (owner tells Claude; regions change rarely). Possible later.
- Member amenity fields (dog-friendly etc.), an FAQ page: later phases.
- Any change to existing pages beyond a "Browse by region" link on the member directory.

## Anti-goals
- Thin pages: no city page with fewer than 2 breweries; no region page with fewer than 2.
- Drafts, Sample members, or anything unpublished appearing.
- A page saying something untrue (e.g. "open today" in the wrong time zone).

## Decisions (owner)
- **Option C:** region pages, plus city pages for cities with **2 or more** breweries.
- Claude names the regions; owner renamed "Inland Empire West" to **West Valley**.
- **Only breweries count** toward the 2-or-more rule (`member_type = producer`). Mobile
  members and Affiliate Members show lower on a page, under "Also nearby", and don't count.
- Orange County stays as a region (members' other locations).
- Regions are defined **in code**, not editable in Guild Settings.

## Regions (city → region map, in code)
| Slug | Name | Cities (today's members first, then towns pre-mapped) |
|---|---|---|
| west-valley | West Valley | Ontario, Rancho Cucamonga, Upland, Chino, Chino Hills; Montclair, Fontana, Pomona, Claremont, Eastvale |
| riverside-corona | Riverside & Corona | Riverside, Corona, Norco; Jurupa Valley, Moreno Valley, Perris |
| coachella-valley | Coachella Valley | Palm Springs, Cathedral City, Indio, Thousand Palms; Palm Desert, Rancho Mirage, La Quinta, Coachella, Desert Hot Springs, Indian Wells |
| orange-county | Orange County | Irvine, San Clemente, John Wayne Airport; Anaheim, Orange, Santa Ana, Costa Mesa, Huntington Beach, Fullerton |
| redlands-san-bernardino | Redlands & San Bernardino | Redlands; San Bernardino, Yucaipa, Loma Linda, Highland, Colton, Rialto |
| mountains-high-desert | Mountains & High Desert | Hesperia, Idyllwild; Victorville, Apple Valley, Big Bear Lake, Lake Arrowhead, Yucca Valley, Joshua Tree, Twentynine Palms |
| temecula-valley | Temecula Valley | Temecula, Murrieta, Lake Elsinore, Menifee, Hemet, Wildomar |

City matching ignores case and extra spaces. A city in no region (today: Lake Havasu City)
appears on no region page and keeps its normal profile.

## Pages
- Region: `/breweries/{region-slug}`. City: `/breweries/{city-slug}` (e.g. `riverside`,
  `rancho-cucamonga`). City and region slugs never collide (checked by a test).
- A region or city below the threshold returns the site's 404 (not an empty page), and is
  left out of the sitemap, llms.txt and every link.
- **Index:** `/breweries` lists every region page and city page that's showing, with counts.

Page content, top to bottom:
1. Heading "Breweries in {name}" (regions: "Breweries in the Coachella Valley" where "the"
   reads naturally — names carry their own article).
2. One summary sentence: "{N} independent Guild breweries in {city list}." Written for AI
   tools to quote.
3. Brewery list (producers), alphabetical: logo, name, city, an "Open today {hours}" or
   "Closed today" line in the member's own time zone, the next upcoming event if any, link
   to the profile. Reuses the member directory's look (MemberCardV2 or its pieces).
4. "Upcoming events in {name}": shown events at these breweries in the next 2 weeks.
5. "Also nearby": mobile members and Affiliate Members in the same cities, if any.
6. Links to the other region pages; on a city page, a link to its region.
7. Title/description/canonical/Open Graph like other public pages; `ItemList` JSON-LD
   naming each brewery (with its profile URL) plus `BreadcrumbList`.

## Wiring
- Sitemap and llms.txt (phase 1 builders) add `/breweries`, each showing region page and each
  showing city page; llms.txt gains a "Breweries by region" section.
- Member directory (`/members`) gets a small "Browse by region" link to `/breweries`.
- Public page, so the 21+ gate applies as on other public pages (crawlers pass it).

## Constraints
- Ships to live without the Scan Pass: branch off origin/main, staging first for the owner.
- No migrations, no emails. US spelling. Pages read published members only.
- Server-rendered so crawlers read the text without running scripts.
- "Open today" uses the member's own time zone (as profiles do), never the server's.

## Approaches
- **Regions in code (chosen):** a typed city→region map; pages computed per request.
- Regions in the database with a Guild Settings editor: rejected for now — more work for a
  list that changes rarely.

## Settled after the builder check
- **The unit is a location (a published `members` row).** Each taproom of a multi-location
  business is its own member row with its own city, hours and profile, so it counts and lists
  where it is. A business with taprooms in two regions appears in both. (Today every city with
  2 breweries has 2 different businesses.) *Claude's call.*
- **Thresholds count producers:** a region page shows with 2+ producer locations in its
  cities; a city page with 2+ producer locations in that city.
- **No duplicate pages:** a city page is skipped when its brewery list is identical to its
  region's (today: Redlands vs Redlands & San Bernardino). *Claude's call.*
- **City slugs** come from the member's `city` (lowercase, spaces → hyphens, other characters
  dropped); the page shows the city as written. "John Wayne Airport" is a real city value.
  A city page links to its region only when the region page is showing. *Claude's call.*
- **Member types** are `producer` (breweries, counted and listed), `mobile` and `allied`
  ("Also nearby" only when their city is in the same region/city). A brewery with no hours
  shows no "open today" line. *Claude's call.*
- **Events:** the same source and visibility rules as the profile's events list (hidden
  events never show); the region list is the next 2 weeks; each card shows the next one.
- **21+ gate and maintenance:** both apply automatically to any public page (the gate lets
  known crawlers through by user agent; maintenance mode redirects public pages), so no
  per-route registration. Sitemap/llms.txt already answer 503 during maintenance.

## Left to the builder
Whether to reuse MemberCardV2 whole or compose from its parts; the exact "open today" helper
from `src/lib/hours/open-now.ts`; how many events to show; page copy beyond the summary
sentence; the index page's layout.
