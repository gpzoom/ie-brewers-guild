import type { MemberType } from "@/lib/supabase/types";
import type { SeoMember } from "@/lib/seo/sitemap";
import { computeBreweryPages } from "@/lib/breweries/regions";

/**
 * llms.txt (https://llmstxt.org): a plain-language map of the site for AI
 * tools. Audience to win (owner, 2026-12-01): beer fans looking for where to
 * drink, so members come grouped by city.
 */

const TYPE_LABEL: Record<MemberType, string> = {
  producer: "Brewery",
  mobile: "Mobile member",
  allied: "Affiliate Member",
};

function linkText(s: string): string {
  return s.replace(/([\\[\]])/g, "\\$1");
}

export function buildLlmsTxt(origin: string, members: SeoMember[]): string {
  const byCity = new Map<string, SeoMember[]>();
  for (const member of members) {
    const city = member.city?.trim() || "Other";
    byCity.set(city, [...(byCity.get(city) ?? []), member]);
  }
  const cities = [...byCity.keys()].sort((a, b) => {
    if (a === "Other") return 1;
    if (b === "Other") return -1;
    return a.localeCompare(b);
  });

  const lines = [
    "# Inland Southern California Brewers Guild",
    "",
    "> The Inland Southern California Brewers Guild promotes, supports and connects independent craft breweries, mobile members and industry partners across Inland Southern California.",
    "",
    "Each member's page lists its address, opening hours, links and upcoming events.",
    "",
    "## Main pages",
    "",
    `- [Member directory](${origin}/members): every Guild member, with a map`,
    `- [Events](${origin}/events): upcoming Guild and member events`,
    `- [News](${origin}/news): Guild news`,
    `- [About the Guild](${origin}/about): mission, history and leadership`,
    `- [Frequently asked questions](${origin}/faq): finding breweries, hours, amenities, events and joining`,
    `- [Join the Guild](${origin}/join): membership for craft producers, mobile businesses and industry partners`,
    `- [Membership questions](${origin}/membershipfaq): who can join, what members get and how membership works`,
    `- [Contact](${origin}/contact)`,
    "",
  ];
  const breweryPages = computeBreweryPages(members);
  if (breweryPages.length > 0) {
    lines.push("## Breweries by region and city", "");
    for (const page of breweryPages) {
      const count = page.producers.length;
      lines.push(`- [Breweries in ${linkText(page.heading)}](${origin}/breweries/${page.slug}): ${count} ${count === 1 ? "brewery" : "breweries"}`);
    }
    lines.push("");
  }
  lines.push("## Members by city");
  for (const city of cities) {
    lines.push("", `### ${city}`, "");
    const list = [...byCity.get(city)!].sort((a, b) => a.business_name.localeCompare(b.business_name));
    for (const member of list) {
      lines.push(`- [${linkText(member.business_name)}](${origin}/members/${member.slug}): ${TYPE_LABEL[member.member_type]}`);
    }
  }
  return `${lines.join("\n")}\n`;
}
