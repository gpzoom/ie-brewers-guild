import { faqText, type FaqPart } from "@/lib/seo/faq";

/**
 * The membership questions on /membershipfaq (owner, 2026-12-06): for a
 * business thinking about joining. Wording is fixed here, like /faq; tell
 * Claude to change a question or answer.
 *
 * An answer of null is a placeholder: the page shows "Answer coming soon"
 * with a Contact link. Fill these in before the page goes live.
 */
export type MembershipFaqItem = { id: string; question: string; answer: FaqPart[] | null };

export const MEMBERSHIP_FAQ: MembershipFaqItem[] = [
  {
    id: "who-can-join",
    question: "Who can join the Guild?",
    answer: [
      "Three kinds of businesses can join: producers (breweries, wineries, cideries, meaderies and distilleries in Inland Southern California), mobile businesses such as food trucks, and affiliate businesses that support the industry, such as suppliers.",
    ],
  },
  { id: "dues", question: "How much are dues, and how do I pay?", answer: null },
  {
    id: "benefits",
    question: "What do members get?",
    answer: [
      "Every member gets its own page in the Guild's ",
      { text: "member directory", to: "/members" },
      " and on the member map, with your hours, links and upcoming events. Producers can also post listings in the members-only Producer Marketplace.",
    ],
  },
  {
    id: "independent",
    question: "Do I need to be independently owned?",
    answer: [
      "No. Independent ownership isn't a requirement to join the Guild. ",
      { text: "Read more about the Guild", to: "/about" },
      ".",
    ],
  },
  { id: "license", question: "Do I need a license, or to be open already?", answer: null },
  { id: "approval", question: "How long does approval take?", answer: null },
  { id: "locations", question: "I have more than one location. Do I join once?", answer: null },
  { id: "commitment", question: "Is there a time commitment, such as meetings?", answer: null },
  { id: "cancel", question: "Can I cancel, or change my membership type later?", answer: null },
  {
    id: "update-page",
    question: "How do I update my page after I join?",
    answer: [
      "Sign in with your email address. There's no password: we email you a sign-in link. From your member portal you can update your page any time.",
    ],
  },
];

/** One answer open at a time: clicking the open question closes it. */
export function nextOpen(current: string | null, clicked: string): string | null {
  return current === clicked ? null : clicked;
}

/** FAQPage structured data, leaving out placeholder answers. */
export function membershipFaqJsonLd(items: MembershipFaqItem[], url: string): Record<string, unknown> {
  return {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    url,
    mainEntity: items
      .filter((q): q is MembershipFaqItem & { answer: FaqPart[] } => q.answer !== null)
      .map((q) => ({
        "@type": "Question",
        name: q.question,
        acceptedAnswer: { "@type": "Answer", text: faqText(q.answer) },
      })),
  };
}
