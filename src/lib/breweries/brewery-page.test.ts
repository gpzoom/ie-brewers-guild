import { describe, expect, it } from "vitest";
import type { EventRow, HoursRow, SpecialHoursRow } from "@/lib/supabase/types";
import { assembleBreweryPage, loadWindow, type PageEvent } from "./brewery-page";
import type { BreweryPage } from "./regions";

const TZ = "America/Los_Angeles";
// Tuesday Dec 1 2026, 10:00 am Pacific.
const now = new Date("2026-12-01T18:00:00Z");
const atDays = (days: number, hourUtc = 2) =>
  new Date(Date.UTC(2026, 11, 1 + days, hourUtc)).toISOString(); // 02:00 UTC = 6 pm Pacific the day before

const page: BreweryPage = {
  kind: "region",
  slug: "coachella-valley",
  name: "Coachella Valley",
  heading: "the Coachella Valley",
  cities: ["Indio", "Palm Springs"],
  producers: [
    { slug: "ace", business_name: "Ace Brewing", city: "Indio", member_type: "producer" },
    { slug: "zed", business_name: "Zed Brewing", city: "Palm Springs", member_type: "producer" },
  ],
  nearby: [],
  regionSlug: null,
};

const hour = (o: Partial<HoursRow>): HoursRow => ({
  id: "h",
  member_id: "x",
  weekday: 2, // Tuesday (Dec 1 2026 is a Tuesday)
  opens_at: "12:00:00",
  closes_at: "21:00:00",
  closes_next_day: false,
  is_closed: false,
  ...o,
});

const special = (o: Partial<SpecialHoursRow>): SpecialHoursRow => ({
  id: "s",
  member_id: "x",
  date: "2026-12-01",
  is_closed: true,
  opens_at: null,
  closes_at: null,
  closes_next_day: false,
  note: null,
  ...o,
});

const ev = (o: Partial<EventRow> & { memberSlug?: string; memberName?: string }): PageEvent =>
  ({
    id: "e",
    member_id: "x",
    kind: "event",
    title: "Trivia",
    description: null,
    starts_at: atDays(3),
    ends_at: null,
    all_day: false,
    venue_name: null,
    city: null,
    overlay_status: null,
    overlay_starts_at: null,
    is_hidden: false,
    memberSlug: "ace",
    memberName: "Ace Brewing",
    timezone: TZ,
    ...o,
  }) as PageEvent;

const build = (o: Partial<Parameters<typeof assembleBreweryPage>[0]> = {}) =>
  assembleBreweryPage({
    page,
    logos: new Map(),
    hoursBySlug: new Map(),
    events: [],
    now,
    ...o,
  });

describe("loadWindow", () => {
  it("on a Pacific evening (already tomorrow in UTC), the dates still include today", () => {
    // 7 pm Pacific on Dec 1 = 03:00 UTC on Dec 2.
    const w = loadWindow(new Date("2026-12-02T03:00:00Z"));
    expect(w.fromDate <= "2026-12-01").toBe(true);
    expect(w.toDate >= "2026-12-15").toBe(true);
    expect(Date.parse(w.fromIso)).toBeLessThanOrEqual(Date.parse("2026-12-01T08:00:00Z"));
  });
});

describe("assembleBreweryPage: cards", () => {
  it("one card per brewery, in the page's order, linking its profile", () => {
    const { cards } = build({ logos: new Map([["zed", { logo: "/z.png", logoBackground: "#000" }]]) });
    expect(cards.map((c) => c.slug)).toEqual(["ace", "zed"]);
    expect(cards[1]).toMatchObject({ name: "Zed Brewing", city: "Palm Springs", logo: "/z.png", logoBackground: "#000" });
  });

  it("breweries without weekly hours go to the bottom, A–Z within each group (owner, 2026-12-01)", () => {
    const three: BreweryPage = {
      ...page,
      producers: [
        { slug: "a", business_name: "Ace", city: "Indio", member_type: "producer" },
        { slug: "b", business_name: "Bee", city: "Indio", member_type: "producer" },
        { slug: "c", business_name: "Cee", city: "Indio", member_type: "producer" },
        { slug: "d", business_name: "Dee", city: "Indio", member_type: "producer" },
      ],
    };
    const { cards } = build({
      page: three,
      hoursBySlug: new Map([
        ["a", { timezone: TZ, hours: [], specialHours: [special({ date: "2026-12-24" })] }],
        ["b", { timezone: TZ, hours: [hour({ weekday: 5, is_closed: true, opens_at: null, closes_at: null })], specialHours: [] }],
        ["d", { timezone: TZ, hours: [hour({})], specialHours: [] }],
      ]),
    });
    expect(cards.map((c) => c.slug)).toEqual(["b", "d", "a", "c"]);
  });

  it("today's hours, in the brewery's own time zone", () => {
    const { cards } = build({
      hoursBySlug: new Map([
        ["ace", { timezone: TZ, hours: [hour({})], specialHours: [] }],
        ["zed", { timezone: TZ, hours: [hour({ is_closed: true })], specialHours: [] }],
      ]),
    });
    expect(cards[0].openLine).toBe("Open today 12–9 pm");
    expect(cards[1].openLine).toBe("Closed today");
  });

  it("each card carries its public amenity labels (Kitchen first)", () => {
    const { cards } = build({
      facts: new Map([["ace", { amenities: ["live_music", "dogs"], hasKitchen: true }]]),
    });
    expect(cards[0].amenities).toEqual(["Kitchen", "Dog-friendly", "Live music"]);
    expect(cards[1].amenities).toEqual([]);
  });

  it("no hours on file: no line", () => {
    expect(build().cards[0].openLine).toBeNull();
  });

  it("special hours today win over the weekly hours", () => {
    const { cards } = build({
      hoursBySlug: new Map([
        ["ace", { timezone: TZ, hours: [hour({})], specialHours: [special({})] }],
        ["zed", { timezone: TZ, hours: [hour({})], specialHours: [special({ is_closed: false, opens_at: "11:30:00", closes_at: "17:00:00" })] }],
      ]),
    });
    expect(cards[0].openLine).toBe("Closed today");
    expect(cards[1].openLine).toBe("Open today 11:30 am–5 pm");
  });

  it("split shifts: every shift today, in order", () => {
    const { cards } = build({
      hoursBySlug: new Map([
        [
          "ace",
          {
            timezone: TZ,
            hours: [hour({ opens_at: "17:00:00", closes_at: "22:00:00" }), hour({ opens_at: "11:00:00", closes_at: "14:00:00" })],
            specialHours: [],
          },
        ],
      ]),
    });
    expect(cards[0].openLine).toBe("Open today 11 am–2 pm, 5–10 pm");
  });

  it("only holiday hours on file, none today: no line (not 'Closed today')", () => {
    const { cards } = build({
      hoursBySlug: new Map([["ace", { timezone: TZ, hours: [], specialHours: [special({ date: "2026-12-24" })] }]]),
    });
    expect(cards[0].openLine).toBeNull();
  });

  it("each card shows its soonest event", () => {
    const { cards } = build({
      events: [ev({ id: "b", title: "Later", starts_at: atDays(5) }), ev({ id: "a", title: "Sooner", starts_at: atDays(2) })],
    });
    expect(cards[0].nextEvent?.title).toBe("Sooner");
    expect(cards[0].nextEvent?.when).toBe("Wed, Dec 2 · 6 pm");
    expect(cards[1].nextEvent).toBeNull();
  });
});

describe("assembleBreweryPage: events", () => {
  it("next 2 weeks only, soonest first, hidden and canceled left out", () => {
    const { events } = build({
      events: [
        ev({ id: "late", starts_at: atDays(20) }),
        ev({ id: "past", starts_at: atDays(-1) }),
        ev({ id: "hid", is_hidden: true }),
        ev({ id: "can", overlay_status: "canceled" }),
        ev({ id: "b", starts_at: atDays(4) }),
        ev({ id: "a", starts_at: atDays(2), memberSlug: "zed", memberName: "Zed Brewing" }),
      ],
    });
    expect(events.map((e) => e.id)).toEqual(["a", "b"]);
    expect(events[0]).toMatchObject({ memberSlug: "zed", memberName: "Zed Brewing", when: "Wed, Dec 2 · 6 pm" });
  });

  it("an event already underway, or all day today, still shows", () => {
    const { events } = build({
      events: [
        // Started at 9 am Pacific today, ends at 1 pm.
        ev({ id: "now", starts_at: "2026-12-01T17:00:00Z", ends_at: "2026-12-01T21:00:00Z" }),
        // All day today (stored at local midnight).
        ev({ id: "allday", starts_at: "2026-12-01T08:00:00Z", all_day: true }),
        // Ended at 9 am Pacific today.
        ev({ id: "over", starts_at: "2026-12-01T15:00:00Z", ends_at: "2026-12-01T17:00:00Z" }),
        // All day yesterday.
        ev({ id: "yesterday", starts_at: "2026-11-30T08:00:00Z", all_day: true }),
      ],
    });
    expect(events.map((e) => e.id)).toEqual(["allday", "now"]);
  });

  it("a rescheduled event counts by its new date", () => {
    const { events } = build({
      events: [ev({ id: "r", starts_at: atDays(2), overlay_status: "rescheduled", overlay_starts_at: atDays(16) })],
    });
    expect(events).toEqual([]);
  });

  it("an untitled event uses its venue, else 'Event'; all-day events say so", () => {
    const { events } = build({
      events: [ev({ id: "v", title: null, venue_name: "Fair Grounds" }), ev({ id: "d", title: null, starts_at: atDays(4), all_day: true })],
    });
    expect(events.map((e) => e.title)).toEqual(["Fair Grounds", "Event"]);
    expect(events[1].when).toBe("Fri, Dec 4 · All day");
  });

  it("at most 12", () => {
    const many = Array.from({ length: 15 }, (_, i) => ev({ id: `e${i}`, starts_at: atDays(1 + (i % 10)) }));
    expect(build({ events: many }).events).toHaveLength(12);
  });
});
