import { createFileRoute, Link } from "@tanstack/react-router";
import { getBreweryIndexData } from "@/lib/breweries/brewery-page.server";
import type { BreweryPage } from "@/lib/breweries/regions";

const TITLE = "Breweries by region — Inland Southern California Brewers Guild";
const DESCRIPTION =
  "Find independent Guild breweries by region and city across Inland Southern California, from the West Valley to the Coachella Valley.";

export const Route = createFileRoute("/breweries")({
  loader: () => getBreweryIndexData(),
  head: ({ loaderData }) => ({
    meta: [
      { title: TITLE },
      { name: "description", content: DESCRIPTION },
      { property: "og:title", content: "Breweries by region" },
      { property: "og:description", content: DESCRIPTION },
      { property: "og:type", content: "website" },
    ],
    links: loaderData ? [{ rel: "canonical", href: `${loaderData.siteOrigin}/breweries` }] : [],
  }),
  component: BreweryIndex,
});

function PageLink({ page }: { page: BreweryPage }) {
  const n = page.producers.length;
  return (
    <li>
      <Link
        to="/breweries/$slug"
        params={{ slug: page.slug }}
        className="flex items-center justify-between gap-4 border-b border-border px-5 py-4 hover:bg-[#2A221B]"
      >
        <span className="flex flex-col gap-0.5">
          <span className="font-display text-base font-extrabold uppercase text-foreground">{page.name}</span>
          <span className="text-[13px] text-muted-foreground">{page.cities.join(" · ")}</span>
        </span>
        <span className="shrink-0 text-[13px] font-bold text-primary">
          {n} {n === 1 ? "brewery" : "breweries"} →
        </span>
      </Link>
    </li>
  );
}

function BreweryIndex() {
  const { regions, cities } = Route.useLoaderData();
  const panel = "overflow-hidden rounded-[14px] border border-border bg-[#1E1915] [&>li:last-child>a]:border-b-0";
  return (
    <div className="mx-auto flex max-w-[960px] flex-col gap-8 px-4 pb-16 pt-6 lg:px-8 lg:pt-10">
      <header className="flex flex-col gap-2">
        <p className="text-[11px] font-semibold uppercase tracking-[0.25em] text-primary lg:text-xs">Find a brewery</p>
        <h1 className="text-[26px] lg:text-[38px]">Breweries by region</h1>
        <p className="text-[15px] text-muted-foreground lg:text-base">
          Independent Guild breweries across Inland Southern California. Pick a region or a city, or{" "}
          <Link to="/members" className="font-semibold text-foreground underline underline-offset-2">
            see every member on the map
          </Link>
          .
        </p>
      </header>
      {regions.length > 0 && (
        <section className="flex flex-col gap-3">
          <h2 className="text-xl lg:text-2xl">Regions</h2>
          <ul className={panel}>
            {regions.map((p) => (
              <PageLink key={p.slug} page={p} />
            ))}
          </ul>
        </section>
      )}
      {cities.length > 0 && (
        <section className="flex flex-col gap-3">
          <h2 className="text-xl lg:text-2xl">Cities</h2>
          <ul className={panel}>
            {cities.map((p) => (
              <PageLink key={p.slug} page={p} />
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
