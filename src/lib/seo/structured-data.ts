import type { HoursRow, MemberLinkRow, MemberRow, MemberType } from "@/lib/supabase/types";
import type { ProfileEvent } from "@/lib/events/guest-display";
import type { BreweryPage } from "@/lib/breweries/regions";
import { amenityLabels } from "@/lib/members/amenities";

/**
 * schema.org data for AI answer engines and search
 * (docs/superpowers/specs/2026-12-01-ai-search-phase-1-design.md). Pure:
 * the routes pass it through the router's escaping "script:ld+json" entry.
 * Keys a member has no data for are left out, never sent empty.
 */

const GUILD_NAME = "Inland Southern California Brewers Guild";
/** The Guild's own social pages, as linked in the site header and footer. */
const GUILD_SOCIAL = ["https://www.instagram.com/isc_brewersguild/", "https://www.facebook.com/iebrewersguild/"];
const MAX_EVENTS = 10;

const MEMBER_SCHEMA_TYPE: Record<MemberType, string> = {
  producer: "Brewery",
  mobile: "FoodEstablishment",
  allied: "LocalBusiness",
};

const DAY_NAMES = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const SAME_AS_KINDS = new Set(["website", "instagram", "facebook"]);

const organizationId = (origin: string) => `${origin}/#organization`;

/** "12:00:00" → "12:00". */
function hhmm(time: string): string {
  return time.slice(0, 5);
}

function openingHours(hours: HoursRow[]) {
  return [...hours]
    .filter((h) => !h.is_closed && h.opens_at && h.closes_at && h.weekday >= 0 && h.weekday <= 6)
    .sort((a, b) => a.weekday - b.weekday)
    .map((h) => ({
      "@type": "OpeningHoursSpecification",
      dayOfWeek: `https://schema.org/${DAY_NAMES[h.weekday]}`,
      opens: hhmm(h.opens_at as string),
      closes: hhmm(h.closes_at as string),
    }));
}

function eventStatus(event: ProfileEvent): string {
  switch (event.overlay_status) {
    case "canceled":
      return "https://schema.org/EventCancelled";
    case "postponed":
      return "https://schema.org/EventPostponed";
    case "rescheduled":
      return "https://schema.org/EventRescheduled";
    default:
      return "https://schema.org/EventScheduled";
  }
}

function eventStart(event: ProfileEvent): string {
  return event.overlay_status === "rescheduled" && event.overlay_starts_at ? event.overlay_starts_at : event.starts_at;
}

function eventsLd(member: MemberRow, events: ProfileEvent[], url: string, now: Date) {
  return events
    .filter((e) => !e.is_hidden && Date.parse(eventStart(e)) >= now.getTime())
    .slice(0, MAX_EVENTS)
    .map((e) => {
      const atHome = !e.venue_name;
      const rescheduled = e.overlay_status === "rescheduled" && Boolean(e.overlay_starts_at);
      return {
        "@type": "Event",
        name: e.title ?? e.venue_name ?? member.business_name,
        startDate: eventStart(e),
        ...(e.ends_at && !rescheduled ? { endDate: e.ends_at } : {}),
        eventStatus: eventStatus(e),
        url,
        location: {
          "@type": "Place",
          name: e.venue_name ?? member.business_name,
          address: {
            "@type": "PostalAddress",
            ...(atHome && member.street_address ? { streetAddress: member.street_address } : {}),
            addressLocality: e.city ?? member.city,
            addressRegion: member.state,
          },
        },
        organizer: { "@type": "Organization", name: member.business_name, url },
      };
    });
}

export function memberJsonLd(args: {
  member: MemberRow;
  description: string;
  url: string;
  image: string | null;
  hours: HoursRow[];
  links: MemberLinkRow[];
  events: ProfileEvent[];
  origin: string;
  now: Date;
}): Record<string, unknown> {
  const { member, url, origin } = args;
  const hours = openingHours(args.hours);
  const sameAs = args.links.filter((l) => SAME_AS_KINDS.has(l.kind) && l.url).map((l) => l.url);
  const events = eventsLd(member, args.events, url, args.now);
  // Confirmed amenities only (members.amenities), plus the kitchen switch.
  const features = amenityLabels(member.amenities ?? [], member.has_kitchen === true).map((name) => ({
    "@type": "LocationFeatureSpecification",
    name,
    value: true,
  }));
  // Numeric columns can arrive as text; send numbers or nothing.
  const lat = member.latitude == null ? NaN : Number(member.latitude);
  const lng = member.longitude == null ? NaN : Number(member.longitude);
  const hasGeo = Number.isFinite(lat) && Number.isFinite(lng);

  return {
    "@context": "https://schema.org",
    "@type": MEMBER_SCHEMA_TYPE[member.member_type],
    name: member.business_name,
    description: args.description,
    url,
    ...(args.image ? { image: args.image } : {}),
    ...(member.phone ? { telephone: member.phone } : {}),
    // city/state are always present (mobile members have no street address
    // by design), so the address is always sent with what's known.
    address: {
      "@type": "PostalAddress",
      ...(member.street_address ? { streetAddress: member.street_address } : {}),
      addressLocality: member.city,
      addressRegion: member.state,
      ...(member.postal_code ? { postalCode: member.postal_code } : {}),
      addressCountry: "US",
    },
    ...(hasGeo ? { geo: { "@type": "GeoCoordinates", latitude: lat, longitude: lng } } : {}),
    ...(hours.length > 0 ? { openingHoursSpecification: hours } : {}),
    ...(sameAs.length > 0 ? { sameAs } : {}),
    ...(features.length > 0 ? { amenityFeature: features } : {}),
    memberOf: { "@id": organizationId(origin) },
    ...(events.length > 0 ? { event: events } : {}),
  };
}

/** A "Breweries in …" page: the list of breweries, then Home › Breweries › {name}. */
export function breweryListJsonLd(args: { origin: string; page: BreweryPage; url: string }): [Record<string, unknown>, Record<string, unknown>] {
  const { origin, page, url } = args;
  return [
    {
      "@context": "https://schema.org",
      "@type": "ItemList",
      name: `Breweries in ${page.heading}`,
      url,
      numberOfItems: page.producers.length,
      itemListElement: page.producers.map((p, i) => ({
        "@type": "ListItem",
        position: i + 1,
        url: `${origin}/members/${p.slug}`,
        name: p.business_name,
      })),
    },
    {
      "@context": "https://schema.org",
      "@type": "BreadcrumbList",
      itemListElement: [
        { "@type": "ListItem", position: 1, name: "Home", item: `${origin}/` },
        { "@type": "ListItem", position: 2, name: "Breweries", item: `${origin}/breweries` },
        { "@type": "ListItem", position: 3, name: page.name, item: url },
      ],
    },
  ];
}

export function guildJsonLd(origin: string, logoUrl: string): Record<string, unknown>[] {
  return [
    {
      "@context": "https://schema.org",
      "@type": "Organization",
      "@id": organizationId(origin),
      name: GUILD_NAME,
      url: `${origin}/`,
      logo: logoUrl,
      description:
        "The Inland Southern California Brewers Guild promotes, supports and connects independent craft breweries and industry partners across Inland Southern California.",
      areaServed: "Inland Southern California",
      sameAs: GUILD_SOCIAL,
    },
    {
      "@context": "https://schema.org",
      "@type": "WebSite",
      name: GUILD_NAME,
      url: `${origin}/`,
      publisher: { "@id": organizationId(origin) },
    },
  ];
}
