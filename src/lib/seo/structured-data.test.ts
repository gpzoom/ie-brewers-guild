import { describe, expect, it } from "vitest";
import type { HoursRow, MemberLinkRow, MemberRow } from "@/lib/supabase/types";
import type { ProfileEvent } from "@/lib/events/guest-display";
import { breweryListJsonLd, guildJsonLd, memberJsonLd } from "./structured-data";

const LIVE = "https://iscbrewersguild.org";
const now = new Date("2026-12-01T20:00:00Z");
const at = (days: number) => new Date(now.getTime() + days * 86_400_000).toISOString();

const member = (o: Partial<MemberRow> = {}): MemberRow =>
  ({
    id: "m1",
    slug: "all-points",
    member_type: "producer",
    business_name: "All Points Brewing Co.",
    city: "Riverside",
    state: "CA",
    street_address: "123 Main St",
    postal_code: "92501",
    latitude: null,
    longitude: null,
    phone: null,
    ...o,
  }) as MemberRow;

const hour = (o: Partial<HoursRow>): HoursRow => ({
  id: "h",
  member_id: "m1",
  weekday: 1,
  opens_at: "12:00:00",
  closes_at: "21:00",
  closes_next_day: false,
  is_closed: false,
  ...o,
});

const link = (kind: string, url: string): MemberLinkRow =>
  ({ id: kind, member_id: "m1", kind, label: null, url, sort_order: 0 }) as MemberLinkRow;

const ev = (o: Partial<ProfileEvent>): ProfileEvent =>
  ({
    id: "e",
    member_id: "m1",
    calendar_connection_id: null,
    source: "manual",
    kind: "event",
    external_event_id: null,
    title: "Trivia",
    description: null,
    starts_at: at(2),
    ends_at: null,
    all_day: false,
    venue_name: null,
    city: null,
    address: null,
    overlay_status: null,
    overlay_starts_at: null,
    overlay_note: null,
    overlay_set_at: null,
    is_hidden: false,
    ...o,
  }) as ProfileEvent;

const build = (o: Partial<Parameters<typeof memberJsonLd>[0]> = {}) =>
  memberJsonLd({
    member: member(),
    description: "A brewery in Riverside.",
    url: `${LIVE}/members/all-points`,
    image: null,
    hours: [],
    links: [],
    events: [],
    origin: LIVE,
    now,
    ...o,
  });

describe("memberJsonLd", () => {
  it("types each kind of member", () => {
    expect(build()["@type"]).toBe("Brewery");
    expect(build({ member: member({ member_type: "mobile" }) })["@type"]).toBe("FoodEstablishment");
    expect(build({ member: member({ member_type: "allied" }) })["@type"]).toBe("LocalBusiness");
  });

  it("is a member of the Guild", () => {
    expect(build().memberOf).toEqual({ "@id": `${LIVE}/#organization` });
  });

  it("keeps the address, and leaves out what it doesn't have", () => {
    const out = build();
    expect(out.address).toMatchObject({ addressLocality: "Riverside", streetAddress: "123 Main St" });
    for (const key of ["geo", "openingHoursSpecification", "sameAs", "event", "telephone", "image"]) {
      expect(out).not.toHaveProperty(key);
    }
  });

  it("adds coordinates when known", () => {
    expect(build({ member: member({ latitude: 33.98, longitude: -117.37 }) }).geo).toEqual({
      "@type": "GeoCoordinates",
      latitude: 33.98,
      longitude: -117.37,
    });
  });

  it("coordinates that arrive as text are sent as numbers; junk is left out", () => {
    const asText = member({ latitude: "33.98" as unknown as number, longitude: "-117.37" as unknown as number });
    expect(build({ member: asText }).geo).toMatchObject({ latitude: 33.98, longitude: -117.37 });
    const junk = member({ latitude: "x" as unknown as number, longitude: -117.37 });
    expect(build({ member: junk })).not.toHaveProperty("geo");
  });

  it("weekly hours, skipping closed days", () => {
    const out = build({ hours: [hour({}), hour({ weekday: 0, is_closed: true }), hour({ weekday: 2, opens_at: null })] });
    expect(out.openingHoursSpecification).toEqual([
      { "@type": "OpeningHoursSpecification", dayOfWeek: "https://schema.org/Monday", opens: "12:00", closes: "21:00" },
    ]);
  });

  it("website and social links as sameAs, other links ignored", () => {
    const out = build({
      links: [
        link("website", "https://allpoints.example"),
        link("instagram", "https://instagram.com/allpoints"),
        link("facebook", "https://facebook.com/allpoints"),
        link("instagram_dm", "https://ig.me/m/allpoints"),
      ],
    });
    expect(out.sameAs).toEqual([
      "https://allpoints.example",
      "https://instagram.com/allpoints",
      "https://facebook.com/allpoints",
    ]);
  });

  it("confirmed amenities and the kitchen as amenityFeature; none → left out", () => {
    const out = build({ member: member({ amenities: ["dogs", "patio"], has_kitchen: true } as Partial<MemberRow>) });
    expect(out.amenityFeature).toEqual([
      { "@type": "LocationFeatureSpecification", name: "Kitchen", value: true },
      { "@type": "LocationFeatureSpecification", name: "Dog-friendly", value: true },
      { "@type": "LocationFeatureSpecification", name: "Outdoor patio", value: true },
    ]);
    expect(build()).not.toHaveProperty("amenityFeature");
  });

  it("upcoming shown events, with their status", () => {
    const out = build({
      events: [
        ev({ id: "a", title: "Trivia" }),
        ev({ id: "h", title: "Hidden", is_hidden: true }),
        ev({ id: "p", title: "Past", starts_at: at(-2) }),
        ev({ id: "c", title: "Canceled", overlay_status: "canceled" }),
        ev({ id: "r", title: "Moved", overlay_status: "rescheduled", overlay_starts_at: at(5) }),
        ev({ id: "v", title: "Away", venue_name: "Fair Grounds", city: "Perris" }),
      ],
    });
    const events = out.event as Array<Record<string, unknown>>;
    expect(events.map((e) => e.name)).toEqual(["Trivia", "Canceled", "Moved", "Away"]);
    expect(events[0]).toMatchObject({
      "@type": "Event",
      startDate: at(2),
      eventStatus: "https://schema.org/EventScheduled",
      location: { "@type": "Place", name: "All Points Brewing Co." },
    });
    expect(events[1].eventStatus).toBe("https://schema.org/EventCancelled");
    expect(events[2]).toMatchObject({ eventStatus: "https://schema.org/EventRescheduled", startDate: at(5) });
    expect(events[3].location).toMatchObject({ name: "Fair Grounds", address: { addressLocality: "Perris" } });
  });

  it("at most 10 events", () => {
    const many = Array.from({ length: 14 }, (_, i) => ev({ id: `e${i}`, starts_at: at(i + 1) }));
    expect((build({ events: many }).event as unknown[]).length).toBe(10);
  });
});

describe("breweryListJsonLd", () => {
  it("an ItemList of the breweries, then breadcrumbs", () => {
    const page = {
      kind: "region" as const,
      slug: "coachella-valley",
      name: "Coachella Valley",
      heading: "the Coachella Valley",
      cities: ["Indio"],
      producers: [
        { slug: "a", business_name: "Ace", city: "Indio", member_type: "producer" as const },
        { slug: "b", business_name: "Bee", city: "Indio", member_type: "producer" as const },
      ],
      nearby: [],
      regionSlug: null,
    };
    const [list, crumbs] = breweryListJsonLd({ origin: LIVE, page, url: `${LIVE}/breweries/coachella-valley` });
    expect(list).toMatchObject({
      "@type": "ItemList",
      name: "Breweries in the Coachella Valley",
      url: `${LIVE}/breweries/coachella-valley`,
      numberOfItems: 2,
    });
    expect((list.itemListElement as unknown[])[1]).toEqual({
      "@type": "ListItem",
      position: 2,
      url: `${LIVE}/members/b`,
      name: "Bee",
    });
    expect(crumbs).toMatchObject({ "@type": "BreadcrumbList" });
    expect((crumbs.itemListElement as Array<Record<string, unknown>>).map((c) => c.name)).toEqual([
      "Home",
      "Breweries",
      "Coachella Valley",
    ]);
  });
});

describe("guildJsonLd", () => {
  it("the Guild as an Organization, then the WebSite", () => {
    const [org, site] = guildJsonLd(LIVE, `${LIVE}/assets/logo.svg`);
    expect(org).toMatchObject({
      "@type": "Organization",
      "@id": `${LIVE}/#organization`,
      name: "Inland Southern California Brewers Guild",
      url: `${LIVE}/`,
      logo: `${LIVE}/assets/logo.svg`,
      areaServed: "Inland Southern California",
      sameAs: ["https://www.instagram.com/isc_brewersguild/", "https://www.facebook.com/iebrewersguild/"],
    });
    expect(site).toMatchObject({ "@type": "WebSite", url: `${LIVE}/`, publisher: { "@id": `${LIVE}/#organization` } });
  });
});
