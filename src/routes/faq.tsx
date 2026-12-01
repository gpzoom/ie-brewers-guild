import { createFileRoute } from "@tanstack/react-router";
import { getFaqData } from "@/lib/seo/faq.server";
import { faqJsonLd } from "@/lib/seo/faq";
import { FaqList } from "@/components/faq/FaqList";

const TITLE = "Frequently asked questions — Inland Southern California Brewers Guild";
const DESCRIPTION =
  "Where to find independent craft breweries in Inland Southern California, which are open today, dog-friendly or family-friendly, upcoming beer events, and how a brewery joins the Guild.";

export const Route = createFileRoute("/faq")({
  loader: () => getFaqData(),
  head: ({ loaderData }) => {
    const url = loaderData ? `${loaderData.siteOrigin}/faq` : null;
    return {
      meta: [
        { title: TITLE },
        { name: "description", content: DESCRIPTION },
        { property: "og:title", content: "Frequently asked questions" },
        { property: "og:description", content: DESCRIPTION },
        { property: "og:type", content: "website" },
        // Through the router's escaping ld+json entry (see members_.$slug.tsx).
        ...(loaderData && url ? [{ "script:ld+json": faqJsonLd(loaderData.items, url) }] : []),
      ],
      links: url ? [{ rel: "canonical", href: url }] : [],
    };
  },
  component: FaqPage,
});

function FaqPage() {
  const { items } = Route.useLoaderData();
  return (
    <div className="mx-auto flex max-w-[860px] flex-col gap-8 px-4 pb-16 pt-6 lg:px-8 lg:pt-10">
      <header className="flex flex-col gap-2">
        <p className="text-[11px] font-semibold uppercase tracking-[0.25em] text-primary lg:text-xs">Questions</p>
        <h1 className="text-[26px] lg:text-[38px]">Frequently asked questions</h1>
        <p className="text-[15px] text-muted-foreground lg:text-base">
          Finding a brewery, hours, events and joining the Guild.
        </p>
      </header>
      <FaqList items={items} />
    </div>
  );
}
