import type { EventRow, HoursRow, SpecialHoursRow } from "@/lib/supabase/types";
import { getZonedNow } from "@/lib/hours/open-now";
import type { BreweryPage } from "@/lib/breweries/regions";
import { amenityLabels } from "@/lib/members/amenities";

/**
 * Shapes one "Breweries in …" page (docs/superpowers/specs/2026-12-01-region-city-pages-design.md).
 * Pure: the server function loads the rows. Times are always in the brewery's own time zone.
 */

export type BreweryCard = {
  slug: string;
  name: string;
  city: string;
  logo: string | null;
  logoBackground: string | null;
  /** "Open today 12–9 pm", "Closed today", or null with no hours on file. */
  openLine: string | null;
  nextEvent: { title: string; when: string } | null;
  /** Confirmed amenity labels, "Kitchen" first (src/lib/members/amenities.ts). */
  amenities: string[];
};

export type BreweryEventItem = {
  id: string;
  title: string;
  /** "Wed, Dec 2 · 6 pm" */
  when: string;
  memberName: string;
  memberSlug: string;
  startsAt: string;
};

export type PageEvent = Pick<
  EventRow,
  "id" | "member_id" | "title" | "starts_at" | "ends_at" | "all_day" | "venue_name" | "overlay_status" | "overlay_starts_at" | "is_hidden"
> & { memberSlug: string; memberName: string; timezone: string };

export type NearbyMember = { slug: string; name: string; city: string; type: "Mobile member" | "Affiliate Member" };

/** Everything one page shows (getBreweryPageData). */
export type BreweryPageData = {
  page: BreweryPage;
  cards: BreweryCard[];
  events: BreweryEventItem[];
  nearby: NearbyMember[];
  region: { slug: string; heading: string } | null;
  otherRegions: Array<{ slug: string; heading: string }>;
  siteOrigin: string;
};

export type BreweryHours ={ timezone: string; hours: HoursRow[]; specialHours: SpecialHoursRow[] };

const WINDOW_MS = 14 * 24 * 60 * 60 * 1000;
const MAX_EVENTS = 12;

/** "12:00:00" → "12 pm"; "11:30" → "11:30 am". */
function clock(time: string): { text: string; period: "am" | "pm" } {
  const [h, m] = time.split(":").map(Number);
  const period = h % 24 < 12 ? "am" : "pm";
  const hour12 = h % 12 === 0 ? 12 : h % 12;
  return { text: m ? `${hour12}:${String(m).padStart(2, "0")}` : `${hour12}`, period };
}

function range(opens: string, closes: string): string {
  const a = clock(opens);
  const b = clock(closes);
  return a.period === b.period ? `${a.text}–${b.text} ${b.period}` : `${a.text} ${a.period}–${b.text} ${b.period}`;
}

/**
 * Today's hours in the brewery's own time zone: today's special (holiday) row
 * if there is one, else every weekly shift for today ("11 am–2 pm, 5–10 pm").
 * No weekly hours and no special row for today: nothing is known, so no line.
 */
function openLine(h: BreweryHours | undefined, now: Date): string | null {
  if (!h) return null;
  const today = getZonedNow(now, h.timezone);
  const special = h.specialHours.find((s) => s.date === today.date);
  if (!special && h.hours.length === 0) return null;
  const rows = special ? [special] : h.hours.filter((r) => r.weekday === today.weekday);
  const open = rows
    .filter((r) => !r.is_closed && r.opens_at && r.closes_at)
    .sort((a, b) => (a.opens_at as string).localeCompare(b.opens_at as string));
  if (open.length === 0) return "Closed today";
  return `Open today ${open.map((r) => range(r.opens_at as string, r.closes_at as string)).join(", ")}`;
}

/**
 * What to load for a page at `now`: from a day back (an event underway, an
 * all-day event today, and today's special hours on a Pacific evening, when
 * the UTC date is already tomorrow) to 15 days ahead.
 */
export function loadWindow(now: Date): { fromIso: string; toIso: string; fromDate: string; toDate: string } {
  const from = new Date(now.getTime() - 24 * 3600 * 1000);
  const to = new Date(now.getTime() + 15 * 24 * 3600 * 1000);
  return { fromIso: from.toISOString(), toIso: to.toISOString(), fromDate: from.toISOString().slice(0, 10), toDate: to.toISOString().slice(0, 10) };
}

/** Still worth listing at `now`: not over yet, or an all-day event on today's local date. */
function stillOn(e: PageEvent, now: Date): boolean {
  const start = Date.parse(shownStart(e));
  const rescheduled = e.overlay_status === "rescheduled" && Boolean(e.overlay_starts_at);
  if (e.all_day) {
    return getZonedNow(new Date(start), e.timezone).date >= getZonedNow(now, e.timezone).date;
  }
  const end = !rescheduled && e.ends_at ? Date.parse(e.ends_at) : start;
  return end >= now.getTime();
}

function shownStart(e: PageEvent): string {
  return e.overlay_status === "rescheduled" && e.overlay_starts_at ? e.overlay_starts_at : e.starts_at;
}

function when(e: PageEvent): string {
  const at = new Date(shownStart(e));
  const day = at.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric", timeZone: e.timezone });
  if (e.all_day) return `${day} · All day`;
  const time = at
    .toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", timeZone: e.timezone })
    .replace(":00", "")
    .toLowerCase();
  return `${day} · ${time}`;
}

export function assembleBreweryPage(args: {
  page: BreweryPage;
  logos: Map<string, { logo: string | null; logoBackground: string | null }>;
  hoursBySlug: Map<string, BreweryHours>;
  events: PageEvent[];
  now: Date;
  /** Each brewery's confirmed amenities and kitchen switch, by slug. */
  facts?: Map<string, { amenities: readonly string[]; hasKitchen: boolean }>;
}): { cards: BreweryCard[]; events: BreweryEventItem[] } {
  const start = args.now.getTime();
  const upcoming = args.events
    .filter((e) => !e.is_hidden && e.overlay_status !== "canceled" && e.overlay_status !== "postponed")
    .filter((e) => stillOn(e, args.now) && Date.parse(shownStart(e)) < start + WINDOW_MS)
    .sort((a, b) => Date.parse(shownStart(a)) - Date.parse(shownStart(b)))
    .map((e) => ({
      id: e.id,
      title: e.title ?? e.venue_name ?? "Event",
      when: when(e),
      memberName: e.memberName,
      memberSlug: e.memberSlug,
      startsAt: shownStart(e),
    }));

  const cards = args.page.producers.map((p) => {
    const next = upcoming.find((e) => e.memberSlug === p.slug);
    const logo = args.logos.get(p.slug);
    return {
      slug: p.slug,
      name: p.business_name,
      city: (p.city ?? "").trim(),
      logo: logo?.logo ?? null,
      logoBackground: logo?.logoBackground ?? null,
      openLine: openLine(args.hoursBySlug.get(p.slug), args.now),
      nextEvent: next ? { title: next.title, when: next.when } : null,
      amenities: amenityLabels(args.facts?.get(p.slug)?.amenities ?? [], args.facts?.get(p.slug)?.hasKitchen === true),
    };
  });

  // Owner, 2026-12-01: breweries that haven't filled out their weekly hours
  // (no day with times or marked closed) go to the bottom; A–Z within each group.
  const hasWeeklyHours = (slug: string) =>
    (args.hoursBySlug.get(slug)?.hours ?? []).some((r) => r.is_closed || (r.opens_at && r.closes_at));
  const ranked = [...cards.filter((c) => hasWeeklyHours(c.slug)), ...cards.filter((c) => !hasWeeklyHours(c.slug))];

  return { cards: ranked, events: upcoming.slice(0, MAX_EVENTS) };
}
