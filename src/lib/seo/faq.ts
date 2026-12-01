import { computeBreweryPages, type AreaMember } from "@/lib/breweries/regions";
import { amenityLabels, AMENITIES } from "@/lib/members/amenities";

/**
 * The public FAQ (/faq), written for beer fans looking for where to drink
 * (owner, 2026-12-01): short answers AI tools can quote, each pointing at the
 * page that holds the details. Numbers and region names come from the live
 * member list, so the answers never go stale. The Join answer follows the
 * JOIN_OPEN Worker var: "opens soon" until the owner opens Join.
 *
 * Wording is fixed here (owner chose fixed text over an editing screen);
 * tell Claude to change a question or answer.
 */

export type FaqLink = { text: string; to: "/breweries" | "/members" | "/events" | "/about" | "/join" | "/contact" };
export type FaqPart = string | FaqLink;
export type FaqItem = { id: string; question: string; answer: FaqPart[] };

export type FaqFacts = {
  breweries: number;
  mobile: number;
  affiliates: number;
  /** Region pages that exist, in table order. */
  regions: string[];
  joinOpen: boolean;
};

/** A published member row; a multi-location business is several rows sharing a business_id. */
export type FaqMember = AreaMember & { business_id?: string | null };

export function faqFacts(members: FaqMember[], joinOpen: boolean): FaqFacts {
  // One per business, as the /members directory shows them (directory.ts groups the same way).
  const count = (t: AreaMember["member_type"]) =>
    new Set(members.filter((m) => m.member_type === t).map((m) => m.business_id ?? m.slug)).size;
  return {
    breweries: count("producer"),
    mobile: count("mobile"),
    affiliates: count("allied"),
    regions: computeBreweryPages(members)
      .filter((p) => p.kind === "region")
      .map((p) => p.name),
    joinOpen,
  };
}

function plural(n: number, one: string, many: string): string {
  return `${n} ${n === 1 ? one : many}`;
}

/** "A", "A and B", "A, B and C". */
function listJoin(items: string[]): string {
  if (items.length <= 1) return items.join("");
  return `${items.slice(0, -1).join(", ")} and ${items[items.length - 1]}`;
}

export function faqText(parts: FaqPart[]): string {
  return parts.map((p) => (typeof p === "string" ? p : p.text)).join("");
}

export function buildFaq(f: FaqFacts): FaqItem[] {
  const groups = [
    plural(f.breweries, "brewery or craft producer", "breweries and other craft producers"),
    ...(f.mobile > 0 ? [plural(f.mobile, "mobile member", "mobile members")] : []),
    ...(f.affiliates > 0 ? [plural(f.affiliates, "affiliate business", "affiliate businesses")] : []),
  ];
  const amenities = listJoin(amenityLabels(AMENITIES.map((a) => a.key), true));

  return [
    {
      id: "find",
      question: "Where can I find craft breweries in Inland Southern California?",
      answer: [
        "Browse ",
        { text: "Breweries by region", to: "/breweries" },
        " to see Guild breweries in each part of Inland Southern California, or use the ",
        { text: "member map", to: "/members" },
        " to find one near you. Each brewery's page lists its address, hours, links and upcoming events.",
      ],
    },
    {
      id: "open-today",
      question: "Which breweries are open today?",
      answer: [
        "Pick a region or city on ",
        { text: "Breweries by region", to: "/breweries" },
        " to see which breweries are open today and their hours, for breweries that list them. A brewery's own page lists its weekly hours and any special hours. Hours can change, so check the brewery's page before you go.",
      ],
    },
    {
      id: "amenities",
      question: "Which breweries are dog-friendly, family-friendly, have a patio or serve food?",
      answer: [
        `Breweries list what they offer: ${amenities}. Look for these labels on each brewery's page and on the `,
        { text: "Breweries by region", to: "/breweries" },
        " pages.",
      ],
    },
    {
      id: "events",
      question: "What beer events are coming up?",
      answer: [
        "The ",
        { text: "Events", to: "/events" },
        " page lists upcoming Guild and member events. Each brewery's page also shows its own upcoming events.",
      ],
    },
    {
      id: "area",
      question: "What area does the Guild cover?",
      answer: [
        f.regions.length > 0
          ? `Inland Southern California and nearby areas, including ${listJoin(f.regions)}. `
          : "Inland Southern California. ",
        "See ",
        { text: "Breweries by region", to: "/breweries" },
        " for the cities in each area.",
      ],
    },
    {
      id: "how-many",
      question: "How many breweries belong to the Guild?",
      answer: [
        `The Guild has ${listJoin(groups)}. See them all in the `,
        { text: "member directory", to: "/members" },
        ".",
      ],
    },
    {
      id: "what-is",
      question: "What is the Inland Southern California Brewers Guild?",
      answer: [
        "A nonprofit trade association that promotes, supports and advocates for independently owned craft alcohol producers in Inland Southern California: breweries, wineries, cideries, meaderies and distilleries, plus the businesses that support them. ",
        { text: "Read more about the Guild", to: "/about" },
        ".",
      ],
    },
    {
      id: "independent",
      question: "Are Guild breweries independently owned?",
      answer: [
        "The Guild exists to promote and support independently owned craft producers. Its producer members are local breweries, wineries, cideries, meaderies and distilleries. ",
        { text: "Read more about the Guild", to: "/about" },
        ".",
      ],
    },
    {
      id: "age",
      question: "Do I need to be 21 to visit a brewery?",
      answer: [
        "You must be 21 or older to drink alcohol and to use this site. Some breweries welcome younger guests with an adult: look for the Family-friendly label on a brewery's page, or check with the brewery before you go.",
      ],
    },
    {
      id: "join",
      question: "How does a brewery join the Guild?",
      answer: f.joinOpen
        ? [
            "Breweries and other independent producers, mobile businesses such as food trucks, and affiliate businesses such as suppliers can apply on the ",
            { text: "Join the Guild", to: "/join" },
            " page. You'll see a preview of your member page in seconds, and the Guild reviews every application before the page goes live.",
          ]
        : [
            "Online joining opens soon for breweries and other independent producers, mobile businesses such as food trucks, and affiliate businesses such as suppliers. Until then, ",
            { text: "contact us", to: "/contact" },
            " and we'll help you get started.",
          ],
    },
    {
      id: "contact",
      question: "How do I contact the Guild?",
      answer: ["Send us a message on the ", { text: "Contact", to: "/contact" }, " page."],
    },
  ];
}

export function faqJsonLd(items: FaqItem[], url: string): Record<string, unknown> {
  return {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    url,
    mainEntity: items.map((q) => ({
      "@type": "Question",
      name: q.question,
      acceptedAnswer: { "@type": "Answer", text: faqText(q.answer) },
    })),
  };
}
