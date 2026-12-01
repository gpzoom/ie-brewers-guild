import type { MemberType } from "@/lib/supabase/types";

/**
 * Which "Breweries in …" pages exist (docs/superpowers/specs/2026-12-01-region-city-pages-design.md).
 * Owner, 2026-12-01: a page per region, plus a page per city; each needs 2 or more breweries
 * (producer locations). Mobile members and Affiliate Members show as "nearby" but don't count.
 * Regions are set here in code; tell Claude to move a city or add a town.
 */

export type AreaMember = {
  slug: string;
  business_name: string;
  city: string | null;
  member_type: MemberType;
};

export type Region = { slug: string; name: string; heading: string; cities: string[] };

export const REGIONS: ReadonlyArray<Region> = [
  {
    slug: "west-valley",
    name: "West Valley",
    heading: "West Valley",
    cities: ["Ontario", "Rancho Cucamonga", "Upland", "Chino", "Chino Hills", "Montclair", "Fontana", "Pomona", "Claremont", "Eastvale"],
  },
  {
    slug: "riverside-corona",
    name: "Riverside & Corona",
    heading: "Riverside & Corona",
    cities: ["Riverside", "Corona", "Norco", "Jurupa Valley", "Moreno Valley", "Perris"],
  },
  {
    slug: "coachella-valley",
    name: "Coachella Valley",
    heading: "the Coachella Valley",
    cities: [
      "Palm Springs",
      "Cathedral City",
      "Indio",
      "Thousand Palms",
      "Palm Desert",
      "Rancho Mirage",
      "La Quinta",
      "Coachella",
      "Desert Hot Springs",
      "Indian Wells",
    ],
  },
  {
    slug: "orange-county",
    name: "Orange County",
    heading: "Orange County",
    cities: ["Irvine", "San Clemente", "John Wayne Airport", "Anaheim", "Orange", "Santa Ana", "Costa Mesa", "Huntington Beach", "Fullerton"],
  },
  {
    slug: "redlands-san-bernardino",
    name: "Redlands & San Bernardino",
    heading: "Redlands & San Bernardino",
    cities: ["Redlands", "San Bernardino", "Yucaipa", "Loma Linda", "Highland", "Colton", "Rialto"],
  },
  {
    slug: "mountains-high-desert",
    name: "Mountains & High Desert",
    heading: "the Mountains & High Desert",
    cities: [
      "Hesperia",
      "Idyllwild",
      "Victorville",
      "Apple Valley",
      "Big Bear Lake",
      "Lake Arrowhead",
      "Yucca Valley",
      "Joshua Tree",
      "Twentynine Palms",
    ],
  },
  {
    slug: "temecula-valley",
    name: "Temecula Valley",
    heading: "the Temecula Valley",
    cities: ["Temecula", "Murrieta", "Lake Elsinore", "Menifee", "Hemet", "Wildomar"],
  },
];

const MIN_BREWERIES = 2;

export type BreweryPage = {
  kind: "region" | "city";
  slug: string;
  name: string;
  /** Reads after "Breweries in …": "the Coachella Valley", "Riverside". */
  heading: string;
  /** The member cities on this page, as written, sorted. */
  cities: string[];
  producers: AreaMember[];
  nearby: AreaMember[];
  /** A city page's region, when that region page is showing. */
  regionSlug: string | null;
};

function cleanCity(city: string): string {
  return city.trim().replace(/\s+/g, " ");
}

/** "Chino Hills" → "chino-hills"; accents dropped, other characters removed. */
export function citySlug(city: string): string {
  return cleanCity(city)
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

const REGION_BY_CITY = new Map<string, Region>(REGIONS.flatMap((r) => r.cities.map((c) => [citySlug(c), r] as const)));

export function regionForCity(city: string | null): Region | null {
  return city ? (REGION_BY_CITY.get(citySlug(city)) ?? null) : null;
}

const byName = (a: AreaMember, b: AreaMember) => a.business_name.localeCompare(b.business_name);

function sameMembers(a: AreaMember[], b: AreaMember[]): boolean {
  return a.length === b.length && a.every((x) => b.some((y) => y.slug === x.slug));
}

export function computeBreweryPages(members: AreaMember[]): BreweryPage[] {
  const located = members.filter((m) => m.city && citySlug(m.city));
  const groups = (pick: (m: AreaMember) => boolean) => {
    const list = located.filter(pick);
    return {
      producers: list.filter((m) => m.member_type === "producer").sort(byName),
      nearby: list.filter((m) => m.member_type !== "producer").sort(byName),
      cities: [...new Set(list.map((m) => cleanCity(m.city as string)))].sort((a, b) => a.localeCompare(b)),
    };
  };

  const regionPages: BreweryPage[] = [];
  for (const region of REGIONS) {
    const g = groups((m) => regionForCity(m.city)?.slug === region.slug);
    if (g.producers.length < MIN_BREWERIES) continue;
    regionPages.push({ kind: "region", slug: region.slug, name: region.name, heading: region.heading, ...g, regionSlug: null });
  }

  const citySlugs = [...new Set(located.map((m) => citySlug(m.city as string)))].sort();
  const cityPages: BreweryPage[] = [];
  for (const slug of citySlugs) {
    const g = groups((m) => citySlug(m.city as string) === slug);
    if (g.producers.length < MIN_BREWERIES) continue;
    const name = g.cities[0];
    const region = regionPages.find((r) => r.slug === regionForCity(name)?.slug) ?? null;
    // A city page that would list exactly its region's breweries is a twin: skip it.
    if (region && sameMembers(region.producers, g.producers)) continue;
    cityPages.push({ kind: "city", slug, name, heading: name, ...g, regionSlug: region?.slug ?? null });
  }

  return [...regionPages, ...cityPages];
}
