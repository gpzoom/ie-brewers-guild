import { describe, expect, it } from "vitest";
import { buildSitemapXml, PUBLIC_PAGES, type SeoMember } from "./sitemap";

const LIVE = "https://iscbrewersguild.org";
const member = (o: Partial<SeoMember>): SeoMember => ({
  slug: "a-b",
  business_name: "A B Brewing",
  city: "Riverside",
  member_type: "producer",
  updated_at: "2026-11-30T10:00:00Z",
  ...o,
});

describe("buildSitemapXml", () => {
  it("is an XML urlset", () => {
    const xml = buildSitemapXml(LIVE, []);
    expect(xml.startsWith('<?xml version="1.0" encoding="UTF-8"?>')).toBe(true);
    expect(xml).toContain('<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">');
  });

  it("lists every public page", () => {
    const xml = buildSitemapXml(LIVE, []);
    for (const path of PUBLIC_PAGES) expect(xml).toContain(`<loc>${LIVE}${path}</loc>`);
    expect(xml).not.toContain("/guild");
    expect(PUBLIC_PAGES).toContain("/faq");
    expect(PUBLIC_PAGES.filter((p) => p === "/membershipfaq")).toHaveLength(1);
  });

  it("lists each member's profile with its last update date", () => {
    const xml = buildSitemapXml(LIVE, [member({})]);
    expect(xml).toContain(`<url><loc>${LIVE}/members/a-b</loc><lastmod>2026-11-30</lastmod></url>`);
  });

  it("lists the breweries index and each showing region and city page", () => {
    const xml = buildSitemapXml(LIVE, [
      member({ slug: "a", city: "Riverside" }),
      member({ slug: "b", city: "Riverside" }),
      member({ slug: "c", city: "Corona" }),
    ]);
    expect(xml).toContain(`<loc>${LIVE}/breweries</loc>`);
    expect(xml).toContain(`<loc>${LIVE}/breweries/riverside-corona</loc>`);
    expect(xml).toContain(`<loc>${LIVE}/breweries/riverside</loc>`);
    expect(xml).not.toContain("temecula-valley");
  });

  it("escapes XML characters", () => {
    const xml = buildSitemapXml(LIVE, [member({ slug: "x&y<z" })]);
    expect(xml).toContain("/members/x&amp;y&lt;z</loc>");
    expect(xml).not.toContain("x&y");
  });

  it("leaves out lastmod when the date is missing or unreadable", () => {
    const xml = buildSitemapXml(LIVE, [member({ updated_at: "" })]);
    expect(xml).toContain(`<url><loc>${LIVE}/members/a-b</loc></url>`);
  });
});
