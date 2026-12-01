import { createFileRoute, Link } from "@tanstack/react-router";
import { getBreweryPageData } from "@/lib/breweries/brewery-page.server";
import { BreweryPageView, breweryPageSummary } from "@/components/breweries/BreweryPage";
import { breweryListJsonLd } from "@/lib/seo/structured-data";

// "breweries_" (not "breweries."): this page doesn't render inside the
// /breweries index, which has no Outlet (feedback_tanstack_nested_route_outlet).
export const Route = createFileRoute("/breweries_/$slug")({
  loader: ({ params }) => getBreweryPageData({ data: { slug: params.slug } }),
  head: ({ loaderData }) => {
    if (!loaderData) return {};
    const { page, siteOrigin } = loaderData;
    const url = `${siteOrigin}/breweries/${page.slug}`;
    const title = `Breweries in ${page.heading} — Inland Southern California Brewers Guild`;
    const description = breweryPageSummary(page);
    const [list, crumbs] = breweryListJsonLd({ origin: siteOrigin, page, url });
    return {
      meta: [
        { title },
        { name: "description", content: description },
        { property: "og:title", content: `Breweries in ${page.heading}` },
        { property: "og:description", content: description },
        { property: "og:type", content: "website" },
        { property: "og:url", content: url },
        { name: "twitter:card", content: "summary" },
        // Through the router's escaping ld+json entry (see members_.$slug.tsx).
        { "script:ld+json": list },
        { "script:ld+json": crumbs },
      ],
      links: [{ rel: "canonical", href: url }],
    };
  },
  component: BreweryRoute,
  notFoundComponent: () => (
    <div className="mx-auto my-6 flex max-w-[1120px] flex-col items-center gap-4 rounded-card bg-canvas px-4 py-24 text-center md:my-10">
      <h1 className="font-display text-2xl text-ink">We couldn't find that page</h1>
      <p className="text-ink-muted">There may not be enough Guild breweries there yet.</p>
      <Link
        to="/breweries"
        className="inline-flex min-h-11 items-center rounded-md bg-primary px-5 text-sm font-semibold text-primary-foreground"
      >
        Browse breweries by region
      </Link>
    </div>
  ),
});

function BreweryRoute() {
  return <BreweryPageView data={Route.useLoaderData()} />;
}
