import { createFileRoute, Link } from "@tanstack/react-router";
import { MembershipFaqAccordion } from "@/components/faq/MembershipFaqAccordion";
import { MEMBERSHIP_FAQ, membershipFaqJsonLd } from "@/lib/membership-faq/membership-faq";
import { SITE_URL } from "@/lib/email/build-email-content";

const TITLE = "Membership questions — Inland Southern California Brewers Guild";
const DESCRIPTION =
  "Thinking about joining the Inland Southern California Brewers Guild? Who can join, what members get, dues and how it works.";
const PAGE_URL = `${SITE_URL}/membershipfaq`;

export const Route = createFileRoute("/membershipfaq")({
  head: () => ({
    meta: [
      { title: TITLE },
      { name: "description", content: DESCRIPTION },
      { property: "og:title", content: "Membership questions" },
      { property: "og:description", content: DESCRIPTION },
      { property: "og:type", content: "website" },
      // Through the router's escaping ld+json entry (see faq.tsx).
      { "script:ld+json": membershipFaqJsonLd(MEMBERSHIP_FAQ, PAGE_URL) },
    ],
    links: [{ rel: "canonical", href: PAGE_URL }],
  }),
  component: MembershipFaqPage,
});

const linkClass = "font-semibold text-foreground underline underline-offset-2 hover:text-primary";

function MembershipFaqPage() {
  return (
    <div className="mx-auto flex max-w-[860px] flex-col gap-8 px-4 pb-16 pt-6 lg:px-8 lg:pt-10">
      <header className="flex flex-col gap-2">
        <p className="text-[11px] font-semibold uppercase tracking-[0.25em] text-primary lg:text-xs">Joining the Guild</p>
        <h1 className="text-[26px] lg:text-[38px]">Membership questions</h1>
        <p className="text-[15px] text-muted-foreground lg:text-base">
          Tap a question to see the answer.
        </p>
      </header>
      <MembershipFaqAccordion items={MEMBERSHIP_FAQ} />
      <div className="flex flex-col gap-2 rounded-[14px] border border-border px-5 py-4 text-[15px] text-muted-foreground lg:text-base">
        <p>
          Still have questions?{" "}
          <Link to="/contact" search={{ about: "membership" }} className={linkClass}>
            Ask us
          </Link>
          .
        </p>
        <p>
          Ready to apply?{" "}
          <Link to="/join" className={linkClass}>
            Join the Guild
          </Link>
          .
        </p>
      </div>
    </div>
  );
}
