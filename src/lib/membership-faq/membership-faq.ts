import { faqText, type FaqPart } from "@/lib/seo/faq";

/**
 * The membership questions on /membershipfaq (owner, 2026-12-06): for a
 * business thinking about joining. Wording is fixed here, like /faq; tell
 * Claude to change a question or answer.
 *
 * An answer of null is a placeholder: the page shows "Answer coming soon"
 * with a Contact link. All answered by the owner 2026-12-07.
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
  {
    id: "dues",
    question: "How much are dues, and how do I pay?",
    answer: [
      "Dues are $200 per calendar year, paid by credit card through Zeffy. Until February 1, 2027 there's no charge: right after you submit your ",
      { text: "application", to: "/join" },
      ", register on Zeffy with code FY26 for 100% off. Your $200 yearly dues are due by February 1, 2027. We'll send you the payment link in mid-January.",
    ],
  },
  {
    id: "benefits",
    question: "What do members get?",
    answer: [
      "Every member gets its own profile page in the ",
      { text: "member directory", to: "/members" },
      " and on the member map, with hours, images, links to the member's social media and upcoming events. Producers can also post in the members-only Producer Marketplace. Members are also invited to take part in the Inland Beer Trail and the Guild's Beerfest.",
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
  {
    id: "approval",
    question: "How long does approval take?",
    answer: [
      "Your ",
      { text: "application", to: "/join" },
      " is submitted right away, and approval usually happens within 1 business day.",
    ],
  },
  {
    id: "locations",
    question: "I have more than one location. Do I join once?",
    answer: [
      "Yes, you join once. After you're approved, ",
      { text: "contact the Guild", to: "/contact" },
      " to add your other locations, and each one gets its own profile.",
    ],
  },
  {
    id: "commitment",
    question: "Is there a time commitment, such as meetings?",
    answer: [
      "We meet once per quarter, so the overall time commitment is small. Taking part in meetings is highly encouraged. We rotate locations throughout the year, and we also share a link for anyone who'd like to join a meeting online.",
    ],
  },
  {
    id: "cancel",
    question: "Can I cancel, or change my membership type later?",
    answer: [
      "You can cancel any time, but there are no prorated refunds. To change your membership type, ",
      { text: "contact the Guild", to: "/contact" },
      ".",
    ],
  },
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
