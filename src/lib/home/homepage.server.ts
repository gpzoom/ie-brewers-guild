import { getRequest } from "@tanstack/react-start/server";
import { createServerFn } from "@tanstack/react-start";
import { getSupabaseServerClient, getSupabaseServiceRoleClient } from "@/lib/supabase/server";
import {
  CAROUSEL_WINDOW_DAYS,
  multiLocationCities,
  nextGuildEvent,
  selectCarouselEvents,
  type GuildEvent,
  type HomeEventCard,
  type HomeEventHost,
  type HomeEventInputRow,
  type HomeEventMember,
} from "@/lib/home/member-events";
import {
  DEFAULT_CAROUSEL_DWELL_SECONDS,
  SITE_SETTINGS_COLUMNS,
  toSiteSettingsView,
  type CarouselDwellSeconds,
  type SiteSettingsRow,
} from "@/lib/guild/site-settings";
import { getMemberThemeHex, type MemberThemeName } from "@/lib/theme/member-themes";
import { logoBackgroundColor } from "@/lib/members/logo-background";
import { guildEvents } from "@/data/site";
import { loadGuestInfo } from "@/lib/events/guest-info";
import { CURRENT_SPOTLIGHT } from "@/lib/home/spotlight";
import {
  DEFAULT_SECTIONS,
  SECTION_COLUMNS,
  pacificToday,
  visibleSections,
  type SectionRow,
  type VisibleSection,
} from "@/lib/home/sections";
import { loadHiddenEventIds, withoutHidden } from "@/lib/notifications/hidden-events";

export type HomepageData = {
  cards: HomeEventCard[];
  guildEvent: GuildEvent | null;
  dwellSeconds: CarouselDwellSeconds;
  /** Which version of a shared taproom night shows first this visit. */
  startOffset: 0 | 1;
  /** The uploaded hero image, or null for the built-in one. */
  heroImageUrl: string | null;
  /** The blocks below the hero, in order (src/lib/home/sections.ts). */
  sections: VisibleSection[];
  /** This site's origin, for the Guild's structured data. */
  siteOrigin: string;
};

const EVENT_COLUMNS =
  "id, member_id, kind, title, description, starts_at, ends_at, all_day, venue_name, city, overlay_status, overlay_starts_at, is_hidden";

type MemberRow = {
  id: string;
  slug: string;
  business_name: string;
  theme: string | null;
  timezone: string | null;
  logo_asset_id: string | null;
  logo_background: string | null;
  cover_asset_id: string | null;
  business_id: string | null;
  city: string | null;
};

/** Published members' events (anon client: RLS keeps it to published, unhidden events). */
async function loadCards(now: Date): Promise<HomeEventCard[]> {
  const supabase = await getSupabaseServerClient();
  // A day back catches events still going on; a rescheduled event is found by its new time.
  const from = new Date(now.getTime() - 24 * 3600 * 1000).toISOString();
  const to = new Date(now.getTime() + CAROUSEL_WINDOW_DAYS * 24 * 3600 * 1000).toISOString();
  const { data: eventRows, error } = await supabase
    .from("events")
    .select(EVENT_COLUMNS)
    .eq("kind", "event")
    .or(
      `and(starts_at.gte.${from},starts_at.lt.${to}),and(overlay_starts_at.gte.${from},overlay_starts_at.lt.${to})`,
    );
  if (error) throw new Error(error.message);
  const allRows = (eventRows ?? []) as HomeEventInputRow[];
  // Events with an open closed-day conflict stay off the public site until fixed.
  const hiddenIds = await loadHiddenEventIds(supabase, allRows.map((row) => row.id));
  const rows = withoutHidden(allRows, hiddenIds);
  if (rows.length === 0) return [];

  // Guild Mobile members at taprooms: a stop with a shown link is the
  // taproom's card. A failed read just leaves every card as it was.
  const hostsByEventId = new Map<string, HomeEventHost>();
  const { data: linkRows } = await supabase
    .from("event_hosts")
    .select("event_id, host_member_id")
    .in("event_id", rows.map((row) => row.id))
    .eq("status", "shown");
  const links = (linkRows ?? []) as Array<{ event_id: string; host_member_id: string }>;
  if (links.length) {
    const memberOf = new Map(rows.map((row) => [row.id, row.member_id]));
    const guests = await loadGuestInfo(supabase, links.map((l) => memberOf.get(l.event_id) ?? ""));
    for (const l of links) {
      const guest = guests.get(memberOf.get(l.event_id) ?? "");
      if (guest) hostsByEventId.set(l.event_id, { hostMemberId: l.host_member_id, guest: { name: guest.name, tag: guest.tag } });
    }
  }

  const memberIds = [
    ...new Set([...rows.map((row) => row.member_id), ...[...hostsByEventId.values()].map((h) => h.hostMemberId)]),
  ];

  const { data: memberRows, error: memberError } = await supabase
    .from("members")
    .select("id, slug, business_name, theme, timezone, logo_asset_id, logo_background, cover_asset_id, business_id, city")
    .in("id", memberIds)
    .eq("status", "published");
  if (memberError) throw new Error(memberError.message);
  const published = (memberRows ?? []) as MemberRow[];

  const logoIds = published.map((m) => m.logo_asset_id).filter((id): id is string => Boolean(id));
  const logoUrls = new Map<string, string>();
  if (logoIds.length) {
    // media_assets' own RLS decides readability (approved + a published member's logo).
    const { data: assets } = await supabase
      .from("media_assets")
      .select("id, storage_path")
      .in("id", logoIds);
    for (const asset of (assets ?? []) as Array<{ id: string; storage_path: string }>) {
      logoUrls.set(
        asset.id,
        supabase.storage.from("member-logos").getPublicUrl(asset.storage_path).data.publicUrl,
      );
    }
  }

  // A business with several published locations: the card names the city.
  const businessIds = [...new Set(published.map((m) => m.business_id).filter((id): id is string => Boolean(id)))];
  let locationCities = new Map<string, string>();
  if (businessIds.length) {
    const { data: siblings, error: siblingError } = await supabase
      .from("members")
      .select("id, business_id, city")
      .in("business_id", businessIds)
      .eq("status", "published");
    if (siblingError) throw new Error(siblingError.message);
    locationCities = multiLocationCities(
      (siblings ?? []) as Array<{ id: string; business_id: string | null; city: string | null }>,
    );
  }

  const members = new Map<string, HomeEventMember>();
  for (const m of published) {
    const theme = (m.theme ?? "amber") as MemberThemeName;
    members.set(m.id, {
      id: m.id,
      slug: m.slug,
      businessName: m.business_name,
      themeHex: getMemberThemeHex(theme),
      timezone: m.timezone || "America/Los_Angeles",
      logoUrl: m.logo_asset_id ? (logoUrls.get(m.logo_asset_id) ?? null) : null,
      logoTileHex: logoBackgroundColor(m.logo_background, theme),
      coverAssetId: m.cover_asset_id,
      locationCity: locationCities.get(m.id) ?? null,
    });
  }
  return selectCarouselEvents(rows, members, now, {}, hostsByEventId);
}

/**
 * The carousel's dwell time and the hero image. site_settings is readable
 * only by the super admin, so this public read uses the service role (like
 * getActiveBrandTokens) and falls back to the defaults if it can't.
 */
async function loadSettings(): Promise<{
  dwellSeconds: CarouselDwellSeconds;
  heroImageUrl: string | null;
}> {
  try {
    const service = await getSupabaseServiceRoleClient();
    const { data } = await service
      .from("site_settings")
      .select(SITE_SETTINGS_COLUMNS)
      .eq("id", true)
      .maybeSingle();
    const view = toSiteSettingsView(data as SiteSettingsRow | null);
    return {
      dwellSeconds: view.carouselDwellSeconds,
      heroImageUrl: view.heroImagePath
        ? service.storage.from("site-images").getPublicUrl(view.heroImagePath).data.publicUrl
        : null,
    };
  } catch (err) {
    console.error("getHomepageData: couldn't read site_settings, using defaults", err);
    return { dwellSeconds: DEFAULT_CAROUSEL_DWELL_SECONDS, heroImageUrl: null };
  }
}

/**
 * The ordered blocks below the hero. Service role: the table is super-admin
 * only, so this public read returns just what a visitor needs. Any failure
 * falls back to the default layout.
 */
async function loadSections(now: Date): Promise<VisibleSection[]> {
  try {
    return await loadSectionsWith(await getSupabaseServiceRoleClient(), now, Boolean(CURRENT_SPOTLIGHT));
  } catch (err) {
    console.error("getHomepageData: couldn't read homepage_sections, using the default layout", err);
    return DEFAULT_SECTIONS(Boolean(CURRENT_SPOTLIGHT));
  }
}

/** The core of loadSections, taking the service client (exported for tests). */
export async function loadSectionsWith(
  service: Awaited<ReturnType<typeof getSupabaseServiceRoleClient>>,
  now: Date,
  hasSpotlight: boolean,
): Promise<VisibleSection[]> {
  try {
    const { data, error } = await service
      .from("homepage_sections")
      .select(SECTION_COLUMNS);
    if (error) throw new Error(error.message);
    const rows = (data ?? []) as unknown as SectionRow[];
    if (rows.length === 0) return DEFAULT_SECTIONS(hasSpotlight);

    const publishedSlugs = new Set<string>();
    const needsSlugs = rows.some(
      (r) =>
        r.enabled &&
        r.kind === "image" &&
        r.link_kind === "internal" &&
        r.link_target?.startsWith("/members/"),
    );
    if (needsSlugs) {
      const { data: slugRows, error: slugError } = await service
        .from("members")
        .select("slug")
        .eq("status", "published");
      if (slugError) throw new Error(slugError.message);
      for (const m of (slugRows ?? []) as Array<{ slug: string }>) publishedSlugs.add(m.slug);
    }

    return visibleSections(rows, {
      today: pacificToday(now),
      hasSpotlight,
      publishedSlugs,
      imageUrl: (path) => service.storage.from("site-images").getPublicUrl(path).data.publicUrl,
    });
  } catch (err) {
    console.error("getHomepageData: couldn't read homepage_sections, using the default layout", err);
    return DEFAULT_SECTIONS(hasSpotlight);
  }
}

export const getHomepageData = createServerFn({ method: "GET" }).handler(
  async (): Promise<HomepageData> => {
    const now = new Date();
    const [cards, settings, sections] = await Promise.all([
      loadCards(now).catch((err) => {
        // The homepage must still load without the carousel.
        console.error("getHomepageData: couldn't load member events", err);
        return [] as HomeEventCard[];
      }),
      loadSettings(),
      loadSections(now),
    ]);
    // Which version of a shared night shows first this visit (2026-11-13
    // alternation spec). Picked here so the browser renders the same.
    const startOffset: 0 | 1 = Math.random() < 0.5 ? 0 : 1;
    const siteOrigin = new URL(getRequest().url).origin;
    return { cards, guildEvent: nextGuildEvent(guildEvents, now), startOffset, sections, siteOrigin, ...settings };
  },
);
