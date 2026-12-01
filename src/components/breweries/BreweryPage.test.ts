import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import type { BreweryPageData } from "@/lib/breweries/brewery-page";
import type { BreweryPage } from "@/lib/breweries/regions";

vi.mock("@tanstack/react-router", () => ({
  Link: ({ children, to, params, className }: { children: unknown; to: string; params?: { slug: string }; className?: string }) =>
    createElement("a", { href: to.replace("$slug", params?.slug ?? ""), className }, children as never),
}));

const { BreweryPageView, breweryPageSummary } = await import("./BreweryPage");

const prod = (slug: string, business_name: string, city: string) => ({ slug, business_name, city, member_type: "producer" as const });

const page: BreweryPage = {
  kind: "region",
  slug: "coachella-valley",
  name: "Coachella Valley",
  heading: "the Coachella Valley",
  cities: ["Cathedral City", "Indio", "Palm Springs", "Thousand Palms"],
  producers: [
    prod("cvb", "Coachella Valley Brewing Co.", "Palm Springs"),
    prod("lu", "Luchador Brewing Co.", "Cathedral City"),
    prod("in", "Indio Ales", "Indio"),
    prod("tp", "CVB Thousand Palms", "Thousand Palms"),
  ],
  nearby: [],
  regionSlug: null,
};

const data = (o: Partial<BreweryPageData> = {}): BreweryPageData => ({
  page,
  cards: page.producers.map((p) => ({
    slug: p.slug,
    name: p.business_name,
    city: p.city ?? "",
    logo: null,
    logoBackground: null,
    openLine: p.slug === "cvb" ? "Open today 12–9 pm" : null,
    nextEvent: p.slug === "lu" ? { title: "Lucha Night", when: "Fri, Dec 4 · 7 pm" } : null,
    amenities: [],
  })),
  events: [{ id: "e1", title: "Lucha Night", when: "Fri, Dec 4 · 7 pm", memberName: "Luchador Brewing Co.", memberSlug: "lu", startsAt: "x" }],
  nearby: [],
  region: null,
  otherRegions: [{ slug: "west-valley", heading: "West Valley" }],
  siteOrigin: "https://iscbrewersguild.org",
  ...o,
});

const render = (d: BreweryPageData) => renderToStaticMarkup(createElement(BreweryPageView, { data: d }));

describe("breweryPageSummary", () => {
  it("counts the breweries and names their cities", () => {
    expect(breweryPageSummary(page)).toBe(
      "4 independent Guild breweries in Cathedral City, Indio, Palm Springs and Thousand Palms.",
    );
    expect(breweryPageSummary({ ...page, producers: page.producers.slice(0, 2) })).toBe(
      "2 independent Guild breweries in Cathedral City and Palm Springs.",
    );
  });
});

describe("BreweryPageView", () => {
  it("heading, summary, a linked card per brewery, today's hours and next event", () => {
    const html = render(data());
    expect(html).toContain("Breweries in the Coachella Valley");
    expect(html).toContain("4 independent Guild breweries in");
    for (const slug of ["cvb", "lu", "in", "tp"]) expect(html).toContain(`href="/members/${slug}"`);
    expect(html).toContain("Open today 12–9 pm");
    expect(html).toContain("Next: Lucha Night");
  });

  it("shows a brewery's amenity labels on its card", () => {
    const d = data();
    d.cards[0] = { ...d.cards[0], amenities: ["Dog-friendly", "Outdoor patio"] };
    const html = render(d);
    expect(html).toContain("Dog-friendly");
    expect(html).toContain("Outdoor patio");
  });

  it("lists upcoming events with the brewery's name", () => {
    const html = render(data());
    expect(html).toContain("Upcoming events in the Coachella Valley");
    expect(html).toContain("Fri, Dec 4 · 7 pm");
  });

  it("no events: no events section", () => {
    expect(render(data({ events: [] }))).not.toContain("Upcoming events");
  });

  it("'Also nearby' only when there are nearby members", () => {
    expect(render(data())).not.toContain("Also nearby");
    const html = render(data({ nearby: [{ slug: "taco", name: "Taco Truck", city: "Indio", type: "Mobile member" }] }));
    expect(html).toContain("Also nearby");
    expect(html).toContain('href="/members/taco"');
    expect(html).toContain("Mobile member");
  });

  it("a city page links to its region; every page links other regions and all regions", () => {
    const html = render(
      data({
        page: { ...page, kind: "city", slug: "indio", name: "Indio", heading: "Indio", regionSlug: "coachella-valley" },
        region: { slug: "coachella-valley", heading: "the Coachella Valley" },
      }),
    );
    expect(html).toContain('href="/breweries/coachella-valley"');
    expect(html).toContain('href="/breweries/west-valley"');
    expect(html).toContain('href="/breweries"');
  });
});
