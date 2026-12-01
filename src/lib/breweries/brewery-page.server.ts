import { createServerFn } from "@tanstack/react-start";
import { getRequest } from "@tanstack/react-start/server";
import { notFound } from "@tanstack/react-router";
import { getSupabaseServerClient } from "@/lib/supabase/server";
import { loadDirectory } from "@/lib/members/directory.server";
import { loadHiddenEventIds, withoutHidden } from "@/lib/notifications/hidden-events";
import type { HoursRow, SpecialHoursRow } from "@/lib/supabase/types";
import { computeBreweryPages, REGIONS, type AreaMember, type BreweryPage } from "@/lib/breweries/regions";
import {
  assembleBreweryPage,
  type BreweryCard,
  type BreweryEventItem,
  type BreweryHours,
  type PageEvent,
} from "@/lib/breweries/brewery-page";

/**
 * "Breweries in …" pages, read with the ANON client (RLS: published members
 * and what they show the public). Pages are computed per request, so a member
 * joining, leaving or moving changes them with no deploy.
 */

const EVENT_COLUMNS =
  "id, member_id, title, starts_at, ends_at, all_day, venue_name, overlay_status, overlay_starts_at, is_hidden";

export type NearbyMember = { slug: string; name: string; city: string; type: "Mobile member" | "Affiliate Member" };

export type BreweryPageData = {
  page: BreweryPage;
  cards: BreweryCard[];
  events: BreweryEventItem[];
  nearby: NearbyMember[];
  region: { slug: string; heading: string } | null;
  otherRegions: Array<{ slug: string; heading: string }>;
  siteOrigin: string;
};

async function loadPages() {
  const supabase = await getSupabaseServerClient();
  const { rows, members } = await loadDirectory(supabase);
  const area: AreaMember[] = rows.map((r) => ({
    slug: r.slug,
    business_name: r.business_name,
    city: r.city,
    member_type: r.member_type,
  }));
  return { supabase, rows, members, pages: computeBreweryPages(area) };
}

export const getBreweryIndexData = createServerFn({ method: "GET" }).handler(
  async (): Promise<{ regions: BreweryPage[]; cities: BreweryPage[]; siteOrigin: string }> => {
    const { pages } = await loadPages();
    return {
      regions: pages.filter((p) => p.kind === "region"),
      cities: pages.filter((p) => p.kind === "city"),
      siteOrigin: new URL(getRequest().url).origin,
    };
  },
);

export const getBreweryPageData = createServerFn({ method: "GET" })
  .inputValidator((data: { slug: string }) => ({ slug: String(data?.slug ?? "") }))
  .handler(async ({ data }): Promise<BreweryPageData> => {
    const { supabase, rows, members, pages } = await loadPages();
    const page = pages.find((p) => p.slug === data.slug);
    if (!page) throw notFound();

    const now = new Date();
    const producerSlugs = new Set(page.producers.map((p) => p.slug));
    const producerRows = rows.filter((r) => producerSlugs.has(r.slug));
    const ids = producerRows.map((r) => r.id);
    const slugById = new Map(producerRows.map((r) => [r.id, r.slug]));
    const nameById = new Map(producerRows.map((r) => [r.id, r.business_name]));

    const logos = new Map<string, { logo: string | null; logoBackground: string | null }>();
    for (const m of members) for (const l of m.locations) logos.set(l.slug, { logo: m.logo, logoBackground: m.logoBackground });

    const from = now.toISOString();
    const to = new Date(now.getTime() + 15 * 24 * 3600 * 1000).toISOString();
    const [zones, hours, special, events] = await Promise.all([
      supabase.from("members").select("id, timezone").in("id", ids),
      supabase.from("hours").select("*").in("member_id", ids),
      supabase.from("special_hours").select("*").in("member_id", ids).gte("date", from.slice(0, 10)).lte("date", to.slice(0, 10)),
      supabase
        .from("events")
        .select(EVENT_COLUMNS)
        .in("member_id", ids)
        .eq("kind", "event")
        .or(`and(starts_at.gte.${from},starts_at.lt.${to}),and(overlay_starts_at.gte.${from},overlay_starts_at.lt.${to})`),
    ]);
    if (zones.error || hours.error || special.error || events.error) {
      throw new Error("Couldn't load this page — try again.");
    }

    const zoneById = new Map(((zones.data ?? []) as Array<{ id: string; timezone: string }>).map((z) => [z.id, z.timezone]));
    const hoursBySlug = new Map<string, BreweryHours>();
    for (const id of ids) {
      hoursBySlug.set(slugById.get(id) as string, {
        timezone: zoneById.get(id) ?? "America/Los_Angeles",
        hours: ((hours.data ?? []) as HoursRow[]).filter((h) => h.member_id === id),
        specialHours: ((special.data ?? []) as SpecialHoursRow[]).filter((s) => s.member_id === id),
      });
    }

    const rawEvents = (events.data ?? []) as Array<Omit<PageEvent, "memberSlug" | "memberName" | "timezone">>;
    const hidden = await loadHiddenEventIds(supabase, rawEvents.map((e) => e.id));
    const pageEvents: PageEvent[] = withoutHidden(rawEvents, hidden).map((e) => ({
      ...e,
      memberSlug: slugById.get(e.member_id) as string,
      memberName: nameById.get(e.member_id) as string,
      timezone: zoneById.get(e.member_id) ?? "America/Los_Angeles",
    }));

    const { cards, events: eventItems } = assembleBreweryPage({ page, logos, hoursBySlug, events: pageEvents, now });

    const regionPages = pages.filter((p) => p.kind === "region");
    const region = page.regionSlug ? (regionPages.find((p) => p.slug === page.regionSlug) ?? null) : null;
    return {
      page,
      cards,
      events: eventItems,
      nearby: page.nearby.map((n) => ({
        slug: n.slug,
        name: n.business_name,
        city: (n.city ?? "").trim(),
        type: n.member_type === "mobile" ? "Mobile member" : "Affiliate Member",
      })),
      region: region ? { slug: region.slug, heading: region.heading } : null,
      otherRegions: regionPages
        .filter((p) => p.slug !== page.slug && p.slug !== page.regionSlug)
        .sort((a, b) => REGIONS.findIndex((r) => r.slug === a.slug) - REGIONS.findIndex((r) => r.slug === b.slug))
        .map((p) => ({ slug: p.slug, heading: p.heading })),
      siteOrigin: new URL(getRequest().url).origin,
    };
  });
