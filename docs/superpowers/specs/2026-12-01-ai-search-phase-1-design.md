# AI search, phase 1: open the door, make each member readable

Owner request 2026-12-01: make the site visible to AI answer engines (ChatGPT search,
Perplexity, Google AI, Claude). Audience to win: **beer fans looking for where to drink**.
Owner decisions: AI may **answer** questions with the site's content; AI may **not train** on it.

## Goals
- Answer bots can find and read every public page; training bots are turned away.
- Each member profile tells a machine what the business is, where, when it's open, and what's on.
- Nothing visible on the site changes.

## Non-goals (later phases, each its own design)
City pages ("Breweries in Temecula"), member amenity fields, FAQ page, Search Console /
Bing Webmaster setup (owner, with steps from Claude).

## Approaches
- **Live from the database (chosen):** robots.txt, sitemap.xml and llms.txt are server routes
  that read published members on each request, so a new member or a changed address shows up
  without a deploy.
- Static files written at build time: rejected, they go stale whenever a member edits a profile.

## Design
1. **/robots.txt** (server route). Answer and search bots allowed (Googlebot, Bingbot,
   OAI-SearchBot, ChatGPT-User, PerplexityBot, Perplexity-User, Claude-SearchBot, Claude-User,
   Applebot, DuckDuckBot). Training bots disallowed site-wide (GPTBot, ClaudeBot, anthropic-ai,
   CCBot, Google-Extended, Applebot-Extended, meta-externalagent, Bytespider). Every group
   disallows the private areas (Guild dashboard, portal, admin, api, Scan Pass and token links,
   sign-in, maintenance, survey results). `Content-Signal: search=yes, ai-input=yes, ai-train=no`.
   Points to the sitemap.
2. **/sitemap.xml** (server route): the public pages plus every published member profile, with
   the member's last update as `lastmod`.
3. **/llms.txt** (server route): plain-language summary of the Guild and the area it serves,
   links to the main pages, and every published member grouped by city with its type and link.
4. **Profile structured data** (replaces today's plain LocalBusiness): producers are `Brewery`,
   mobile members `FoodEstablishment`, Affiliate Members `LocalBusiness`; plus coordinates,
   weekly opening hours, website and social links (`sameAs`), `memberOf` the Guild, and
   upcoming shown events as `Event` (canceled / postponed / rescheduled mapped to schema.org
   event status). Still emitted through the router's escaping `script:ld+json`.
5. **Homepage structured data:** the Guild as an `Organization` (name, logo, area served:
   Inland Southern California, social links where the site has them) plus `WebSite`.
6. **Owner step:** Cloudflare's AI bot blocking and managed robots.txt can override item 1;
   Claude gives click-by-click steps to check them.

## Constraints
- Shared database, no migrations needed. No emails. US spelling.
- Ships to live without the Scan Pass (branch off origin/main); staging first for the owner to see.

## Left to the builder
Exact private-path list (from the route files), event cap per profile, how the Guild's social
links are found, test shape.
