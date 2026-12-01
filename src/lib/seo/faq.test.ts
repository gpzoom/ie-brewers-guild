import { describe, expect, it } from "vitest";
import { buildFaq, faqFacts, faqJsonLd, faqText, type FaqFacts } from "./faq";
import type { AreaMember } from "@/lib/breweries/regions";

const facts = (o: Partial<FaqFacts> = {}): FaqFacts => ({
  breweries: 18,
  mobile: 4,
  affiliates: 7,
  regions: ["West Valley", "Riverside & Corona", "Temecula Valley"],
  joinOpen: false,
  ...o,
});

const byId = (f: FaqFacts, id: string) => {
  const item = buildFaq(f).find((q) => q.id === id);
  if (!item) throw new Error(`no ${id}`);
  return { ...item, text: faqText(item.answer) };
};

describe("buildFaq", () => {
  it("asks the beer-fan questions first and ends with joining and contact", () => {
    const ids = buildFaq(facts()).map((q) => q.id);
    expect(ids).toEqual([
      "find",
      "open-today",
      "amenities",
      "events",
      "area",
      "how-many",
      "what-is",
      "independent",
      "age",
      "join",
      "contact",
    ]);
  });

  it("gives every question a unique id and a non-empty answer", () => {
    const items = buildFaq(facts());
    expect(new Set(items.map((q) => q.id)).size).toBe(items.length);
    for (const q of items) {
      expect(q.question.endsWith("?")).toBe(true);
      expect(faqText(q.answer).length).toBeGreaterThan(20);
    }
  });

  it("counts breweries, mobile members and affiliates from live numbers", () => {
    const { text } = byId(facts(), "how-many");
    expect(text).toContain("18 breweries and other craft producers");
    expect(text).toContain("4 mobile members");
    expect(text).toContain("7 affiliate businesses");
  });

  it("uses singular words for a count of one and leaves out zero groups", () => {
    const { text } = byId(facts({ breweries: 1, mobile: 0, affiliates: 1 }), "how-many");
    expect(text).toContain("1 brewery or craft producer");
    expect(text).not.toContain("mobile");
    expect(text).toContain("1 affiliate business");
  });

  it("names the regions that have brewery pages", () => {
    const { text } = byId(facts(), "area");
    expect(text).toContain("nearby areas, including West Valley, Riverside & Corona and Temecula Valley");
  });

  it("still answers the area question when no region page exists yet", () => {
    const { text } = byId(facts({ regions: [] }), "area");
    expect(text).toContain("Inland Southern California");
    expect(text).not.toContain("including");
  });

  it("sends would-be members to the Join page when joining is open", () => {
    const item = byId(facts({ joinOpen: true }), "join");
    expect(item.answer).toContainEqual({ text: "Join the Guild", to: "/join" });
    expect(item.text).toContain("reviews every application");
  });

  it("says joining opens soon and points to Contact while it is closed", () => {
    const item = byId(facts({ joinOpen: false }), "join");
    expect(item.text).toContain("opens soon");
    expect(item.answer).toContainEqual({ text: "contact us", to: "/contact" });
    expect(item.answer.some((p) => typeof p !== "string" && p.to === "/join")).toBe(false);
  });

  it("lists the amenity labels visitors actually see", () => {
    const { text } = byId(facts(), "amenities");
    for (const label of ["Dog-friendly", "Family-friendly", "Outdoor patio", "Kitchen", "Food trucks often"]) {
      expect(text).toContain(label);
    }
  });

  it("uses US spelling", () => {
    const all = buildFaq(facts({ joinOpen: true }))
      .map((q) => `${q.question} ${faqText(q.answer)}`)
      .join(" ");
    expect(all).not.toMatch(/colour|centre|organis|favourite|neighbour|\btick(ed)?\b/i);
  });
});

describe("faqText", () => {
  it("joins plain text and link text", () => {
    expect(faqText(["See ", { text: "Events", to: "/events" }, "."])).toBe("See Events.");
  });
});

describe("faqFacts", () => {
  const m = (member_type: AreaMember["member_type"], city: string, slug: string): AreaMember => ({
    slug,
    business_name: slug,
    city,
    member_type,
  });

  it("counts each member type and names region pages in table order", () => {
    const f = faqFacts(
      [
        m("producer", "Temecula", "a"),
        m("producer", "Temecula", "b"),
        m("producer", "Ontario", "c"),
        m("producer", "Upland", "d"),
        m("mobile", "Riverside", "e"),
        m("allied", "Riverside", "f"),
      ],
      true,
    );
    expect(f).toEqual({
      breweries: 4,
      mobile: 1,
      affiliates: 1,
      regions: ["West Valley", "Temecula Valley"],
      joinOpen: true,
    });
  });
});

describe("faqFacts locations", () => {
  it("counts a business with several locations once", () => {
    const loc = (slug: string, city: string) => ({
      slug,
      business_name: "Multi",
      city,
      member_type: "producer" as const,
      business_id: "biz-1",
    });
    const f = faqFacts([loc("m-ontario", "Ontario"), loc("m-upland", "Upland"), { ...loc("solo", "Chino"), business_id: null }], false);
    expect(f.breweries).toBe(2);
  });
});

describe("open-today answer", () => {
  it("tells visitors to pick a region or city, where the hours are", () => {
    const { text } = byId(facts(), "open-today");
    expect(text).toContain("Pick a region or city");
    expect(text).toContain("open today");
  });
});

describe("independence (owner, 2026-12-01: not a membership requirement)", () => {
  it("says plainly that independence isn't required", () => {
    const { text } = byId(facts(), "independent");
    expect(text).toContain("isn't a requirement");
  });

  it("doesn't describe would-be members as independent in the join answer", () => {
    for (const joinOpen of [true, false]) {
      expect(byId(facts({ joinOpen }), "join").text).not.toMatch(/independent/i);
    }
  });
});

describe("faqJsonLd", () => {
  it("is a FAQPage whose answers are the plain-text answers", () => {
    const items = buildFaq(facts());
    const ld = faqJsonLd(items, "https://iscbrewersguild.org/faq") as {
      "@type": string;
      url: string;
      mainEntity: Array<{ "@type": string; name: string; acceptedAnswer: { "@type": string; text: string } }>;
    };
    expect(ld["@type"]).toBe("FAQPage");
    expect(ld.url).toBe("https://iscbrewersguild.org/faq");
    expect(ld.mainEntity).toHaveLength(items.length);
    expect(ld.mainEntity[0]).toEqual({
      "@type": "Question",
      name: items[0].question,
      acceptedAnswer: { "@type": "Answer", text: faqText(items[0].answer) },
    });
  });
});
