import { Link } from "@tanstack/react-router";
import { Beer, CalendarDays, Clock, MapPin } from "lucide-react";
import type { BreweryCard, BreweryPageData } from "@/lib/breweries/brewery-page";
import type { BreweryPage } from "@/lib/breweries/regions";

/**
 * "Breweries in …" (docs/superpowers/specs/2026-12-01-region-city-pages-design.md).
 * Same dark look as the member directory; written so a beer fan (or an AI tool)
 * gets the answer in the first two lines.
 */

function joinList(items: string[]): string {
  if (items.length <= 1) return items.join("");
  return `${items.slice(0, -1).join(", ")} and ${items[items.length - 1]}`;
}

/** "4 independent Guild breweries in Cathedral City, Indio, Palm Springs and Thousand Palms." */
export function breweryPageSummary(page: BreweryPage): string {
  const cities = [...new Set(page.producers.map((p) => (p.city ?? "").trim()).filter(Boolean))].sort((a, b) => a.localeCompare(b));
  const n = page.producers.length;
  return `${n} independent Guild ${n === 1 ? "brewery" : "breweries"} in ${joinList(cities)}.`;
}

function Card({ card }: { card: BreweryCard }) {
  return (
    <article className="relative flex gap-4 border-b border-border px-5 py-[18px] last:border-b-0">
      <div
        className="flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-[10px] border border-border bg-white"
        style={card.logo && card.logoBackground ? { backgroundColor: card.logoBackground } : undefined}
      >
        {card.logo ? <img src={card.logo} alt="" className="h-full w-full object-contain" loading="lazy" /> : <Beer className="h-6 w-6 text-primary" />}
      </div>
      <div className="flex min-w-0 flex-1 flex-col gap-1.5">
        <Link
          to="/members/$slug"
          params={{ slug: card.slug }}
          className="font-display text-base font-extrabold uppercase leading-tight text-foreground after:absolute after:inset-0 hover:underline"
        >
          {card.name}
        </Link>
        <p className="flex gap-2 text-[13px] leading-snug text-muted-foreground">
          <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          <span>{card.city}</span>
        </p>
        {card.openLine && (
          <p className="flex gap-2 text-[13px] leading-snug text-foreground">
            <Clock className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            <span>{card.openLine}</span>
          </p>
        )}
        {card.amenities.length > 0 && (
          <ul aria-label="Amenities" className="relative z-10 mt-0.5 flex flex-wrap gap-1.5">
            {card.amenities.map((label) => (
              <li key={label} className="rounded-full border border-border px-2 py-0.5 text-[11px] font-medium text-muted-foreground">
                {label}
              </li>
            ))}
          </ul>
        )}
        {card.nextEvent && (
          <p className="flex gap-2 text-[13px] leading-snug text-foreground">
            <CalendarDays className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            <span>
              Next: {card.nextEvent.title} <span className="text-muted-foreground">· {card.nextEvent.when}</span>
            </span>
          </p>
        )}
      </div>
      <span aria-hidden="true" className="self-center text-[13px] font-bold text-primary">
        →
      </span>
    </article>
  );
}

const sectionTitle = "text-[11px] font-semibold uppercase tracking-[0.25em] text-primary lg:text-xs";
const panel = "overflow-hidden rounded-[14px] border border-border bg-[#1E1915]";

export function BreweryPageView({ data }: { data: BreweryPageData }) {
  const { page } = data;
  return (
    <div className="mx-auto flex max-w-[960px] flex-col gap-8 px-4 pb-16 pt-6 lg:px-8 lg:pt-10">
      <header className="flex flex-col gap-2">
        <p className={sectionTitle}>
          <Link to="/breweries" className="hover:underline">
            Breweries by region
          </Link>
          {data.region && (
            <>
              {" · "}
              <Link to="/breweries/$slug" params={{ slug: data.region.slug }} className="hover:underline">
                {data.region.heading.replace(/^the /, "")}
              </Link>
            </>
          )}
        </p>
        <h1 className="text-[26px] lg:text-[38px]">Breweries in {page.heading}</h1>
        <p className="text-[15px] text-muted-foreground lg:text-base">{breweryPageSummary(page)}</p>
      </header>

      <section aria-label="Breweries" className={panel}>
        {data.cards.map((card) => (
          <Card key={card.slug} card={card} />
        ))}
      </section>

      {data.events.length > 0 && (
        <section className="flex flex-col gap-3">
          <h2 className="text-xl lg:text-2xl">Upcoming events in {page.heading}</h2>
          <ul className={panel}>
            {data.events.map((e) => (
              <li key={e.id} className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 border-b border-border px-5 py-3.5 last:border-b-0">
                <span className="text-[15px] font-semibold text-foreground">{e.title}</span>
                <span className="text-[13px] text-muted-foreground">
                  {e.when} ·{" "}
                  <Link to="/members/$slug" params={{ slug: e.memberSlug }} className="font-semibold text-foreground hover:underline">
                    {e.memberName}
                  </Link>
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {data.nearby.length > 0 && (
        <section className="flex flex-col gap-3">
          <h2 className="text-xl lg:text-2xl">Also nearby</h2>
          <ul className={panel}>
            {data.nearby.map((n) => (
              <li key={n.slug} className="flex flex-wrap items-baseline justify-between gap-x-4 border-b border-border px-5 py-3.5 last:border-b-0">
                <Link to="/members/$slug" params={{ slug: n.slug }} className="text-[15px] font-semibold text-foreground hover:underline">
                  {n.name}
                </Link>
                <span className="text-[13px] text-muted-foreground">
                  {n.type} · {n.city}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {data.otherRegions.length > 0 && (
        <nav aria-label="Other regions" className="flex flex-col gap-3">
          <h2 className="text-xl lg:text-2xl">More breweries</h2>
          <ul className="flex flex-wrap gap-2.5">
            {data.otherRegions.map((r) => (
              <li key={r.slug}>
                <Link
                  to="/breweries/$slug"
                  params={{ slug: r.slug }}
                  className="inline-flex min-h-10 items-center rounded-full border border-border px-4 text-sm font-semibold text-foreground hover:border-primary hover:text-primary"
                >
                  {r.heading.replace(/^the /, "")}
                </Link>
              </li>
            ))}
            <li>
              <Link to="/breweries" className="inline-flex min-h-10 items-center px-2 text-sm font-semibold text-primary hover:underline">
                All regions →
              </Link>
            </li>
          </ul>
        </nav>
      )}
    </div>
  );
}
