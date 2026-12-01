import { describe, expect, it } from "vitest";
import type { MemberType } from "@/lib/supabase/types";
import { citySlug, computeBreweryPages, regionForCity, REGIONS, type AreaMember } from "./regions";

let n = 0;
const m = (city: string | null, member_type: MemberType = "producer", name?: string): AreaMember => {
  n += 1;
  return { slug: `m${n}`, business_name: name ?? `Member ${n}`, city, member_type };
};

/** The published members on 2026-12-01, by city and type. */
const today = (): AreaMember[] => [
  m("Cathedral City"),
  m("Chino"),
  m("Chino Hills"),
  m("Corona"),
  m("Hesperia"),
  m("Idyllwild"),
  m("Indio"),
  m("Irvine"),
  m("Irvine"),
  m("John Wayne Airport"),
  m("Lake Havasu City"),
  m("Norco"),
  m("Norco"),
  m("Ontario"),
  m("Ontario"),
  m("Palm Springs"),
  m("Rancho Cucamonga"),
  m("Rancho Cucamonga"),
  m("Rancho Cucamonga", "mobile"),
  m("Redlands"),
  m("Redlands"),
  m("Riverside"),
  m("Riverside"),
  m("Riverside"),
  m("Riverside"),
  m("Riverside", "allied"),
  m("San Clemente"),
  m("Thousand Palms"),
  m("Upland"),
];

describe("computeBreweryPages", () => {
  it("today: six regions and five cities (Redlands would twin its region)", () => {
    const pages = computeBreweryPages(today());
    expect(pages.filter((p) => p.kind === "region").map((p) => p.slug)).toEqual([
      "west-valley",
      "riverside-corona",
      "coachella-valley",
      "orange-county",
      "redlands-san-bernardino",
      "mountains-high-desert",
    ]);
    expect(pages.filter((p) => p.kind === "city").map((p) => p.slug)).toEqual([
      "irvine",
      "norco",
      "ontario",
      "rancho-cucamonga",
      "riverside",
    ]);
  });

  it("counts producers only; mobile and Affiliate Members are 'nearby'", () => {
    const pages = computeBreweryPages(today());
    const riverside = pages.find((p) => p.slug === "riverside")!;
    expect(riverside.producers).toHaveLength(4);
    expect(riverside.nearby.map((x) => x.member_type)).toEqual(["allied"]);
    const westValley = pages.find((p) => p.slug === "west-valley")!;
    expect(westValley.producers).toHaveLength(7);
    expect(westValley.nearby.map((x) => x.member_type)).toEqual(["mobile"]);
    const mixed = computeBreweryPages([m("Riverside"), m("Riverside", "mobile"), m("Riverside", "allied")]);
    expect(mixed).toEqual([]);
  });

  it("a region needs 2 producers: Temecula Valley appears at 2", () => {
    expect(computeBreweryPages([m("Temecula")])).toEqual([]);
    const pages = computeBreweryPages([m("Temecula"), m("Murrieta")]);
    expect(pages.map((p) => p.slug)).toEqual(["temecula-valley"]);
  });

  it("a city page appears beside its region when the lists differ, and links to it", () => {
    const pages = computeBreweryPages([m("Riverside"), m("Riverside"), m("Corona")]);
    const city = pages.find((p) => p.slug === "riverside")!;
    expect(city).toMatchObject({ kind: "city", name: "Riverside", heading: "Riverside", regionSlug: "riverside-corona" });
    expect(pages.find((p) => p.slug === "riverside-corona")!.regionSlug).toBeNull();
  });

  it("a city outside every region gets a city page but no region", () => {
    const pages = computeBreweryPages([m("Lake Havasu City"), m("Lake Havasu City")]);
    expect(pages).toHaveLength(1);
    expect(pages[0]).toMatchObject({ kind: "city", slug: "lake-havasu-city", regionSlug: null });
  });

  it("sorts producers by name and lists the cities present", () => {
    const pages = computeBreweryPages([m("Indio", "producer", "Zed"), m("Palm Springs", "producer", "Ace")]);
    const cv = pages[0];
    expect(cv.producers.map((p) => p.business_name)).toEqual(["Ace", "Zed"]);
    expect(cv.cities).toEqual(["Indio", "Palm Springs"]);
    expect(cv.heading).toBe("the Coachella Valley");
  });

  it("matches cities whatever their case or spacing; groups them on one city page", () => {
    const pages = computeBreweryPages([m("RIVERSIDE "), m(" riverside"), m("Corona")]);
    expect(pages.map((p) => p.slug)).toEqual(["riverside-corona", "riverside"]);
    expect(pages[1].producers).toHaveLength(2);
  });

  it("ignores members with no city", () => {
    expect(computeBreweryPages([m(null), m(null)])).toEqual([]);
  });
});

describe("helpers", () => {
  it("citySlug", () => {
    expect(citySlug("Chino Hills")).toBe("chino-hills");
    expect(citySlug(" Rancho  Cucamonga ")).toBe("rancho-cucamonga");
    expect(citySlug("La Cañada")).toBe("la-canada");
  });

  it("regionForCity", () => {
    expect(regionForCity("RIVERSIDE ")?.slug).toBe("riverside-corona");
    expect(regionForCity("Lake Havasu City")).toBeNull();
    expect(regionForCity(null)).toBeNull();
  });

  it("no city slug collides with a region slug, and no city is in two regions", () => {
    const regionSlugs = new Set(REGIONS.map((r) => r.slug));
    const all = REGIONS.flatMap((r) => r.cities);
    for (const city of all) expect(regionSlugs.has(citySlug(city))).toBe(false);
    expect(new Set(all.map(citySlug)).size).toBe(all.length);
  });

  it("the West Valley is named West Valley", () => {
    expect(REGIONS.find((r) => r.slug === "west-valley")?.name).toBe("West Valley");
  });
});
