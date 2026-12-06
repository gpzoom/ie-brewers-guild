import { describe, expect, it } from "vitest";
import { buildLlmsTxt } from "./llms";
import type { SeoMember } from "./sitemap";

const LIVE = "https://iscbrewersguild.org";
const m = (o: Partial<SeoMember>): SeoMember => ({
  slug: "x",
  business_name: "X",
  city: "Riverside",
  member_type: "producer",
  updated_at: "2026-11-30T00:00:00Z",
  ...o,
});

describe("buildLlmsTxt", () => {
  it("opens with the Guild's name and a one-line summary", () => {
    const txt = buildLlmsTxt(LIVE, []);
    expect(txt.startsWith("# Inland Southern California Brewers Guild\n")).toBe(true);
    expect(txt).toMatch(/^> .*independent craft breweries.*Inland Southern California/m);
  });

  it("links the main pages", () => {
    const txt = buildLlmsTxt(LIVE, []);
    expect(txt).toContain(`- [Join the Guild](${LIVE}/join): membership for craft producers, mobile businesses and industry partners`);
    for (const path of ["/members", "/events", "/news", "/join", "/faq", "/membershipfaq"]) expect(txt).toContain(`](${LIVE}${path})`);
  });

  it("groups members by city, sorted by city then name, with their type", () => {
    const txt = buildLlmsTxt(LIVE, [
      m({ slug: "z", business_name: "Zed Brewing", city: "Temecula" }),
      m({ slug: "b", business_name: "Bee Taco", city: "Riverside", member_type: "mobile" }),
      m({ slug: "a", business_name: "Ace Supply", city: "Riverside", member_type: "allied" }),
    ]);
    expect(txt).toContain("## Members by city");
    const riverside = txt.indexOf("### Riverside");
    const temecula = txt.indexOf("### Temecula");
    expect(riverside).toBeGreaterThan(-1);
    expect(temecula).toBeGreaterThan(riverside);
    expect(txt.indexOf("Ace Supply")).toBeLessThan(txt.indexOf("Bee Taco"));
    expect(txt).toContain(`- [Ace Supply](${LIVE}/members/a): Affiliate Member`);
    expect(txt).toContain(`- [Bee Taco](${LIVE}/members/b): Mobile member`);
    expect(txt).toContain(`- [Zed Brewing](${LIVE}/members/z): Brewery`);
  });

  it("members without a city go under Other, last", () => {
    const txt = buildLlmsTxt(LIVE, [m({ city: null, business_name: "Nowhere" }), m({ city: "Corona" })]);
    expect(txt.indexOf("### Other")).toBeGreaterThan(txt.indexOf("### Corona"));
    expect(txt).toContain("[Nowhere]");
  });

  it("lists region and city pages before the members, with brewery counts", () => {
    const txt = buildLlmsTxt(LIVE, [
      m({ slug: "a", city: "Palm Springs" }),
      m({ slug: "b", city: "Indio" }),
      m({ slug: "c", city: "Indio", member_type: "mobile" }),
    ]);
    expect(txt).toContain("## Breweries by region and city");
    expect(txt).toContain(`- [Breweries in the Coachella Valley](${LIVE}/breweries/coachella-valley): 2 breweries`);
    expect(txt.indexOf("## Breweries by region and city")).toBeLessThan(txt.indexOf("## Members by city"));
  });

  it("no breweries section when no page is showing", () => {
    expect(buildLlmsTxt(LIVE, [m({})])).not.toContain("## Breweries by region");
  });

  it("escapes brackets in names so links stay intact", () => {
    const txt = buildLlmsTxt(LIVE, [m({ business_name: "Brew [Lab]" })]);
    expect(txt).toContain("- [Brew \\[Lab\\]](");
  });
});
