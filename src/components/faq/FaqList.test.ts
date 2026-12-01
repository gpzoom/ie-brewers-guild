import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { buildFaq } from "@/lib/seo/faq";

vi.mock("@tanstack/react-router", () => ({
  Link: ({ children, to, className }: { children: unknown; to: string; className?: string }) =>
    createElement("a", { href: to, className }, children as never),
}));

const { FaqList } = await import("./FaqList");

const items = buildFaq({ breweries: 3, mobile: 1, affiliates: 0, regions: ["West Valley"], joinOpen: true });
const html = renderToStaticMarkup(createElement(FaqList, { items }));

describe("FaqList", () => {
  it("shows every question as a heading with its answer visible (no click needed)", () => {
    expect(html.match(/<h2 /g)?.length).toBe(items.length);
    expect(html).toContain("Which breweries are open today?");
    expect(html).not.toContain("hidden");
    expect(html).not.toContain("<details");
  });

  it("gives each question an anchor id so a link can jump to it", () => {
    expect(html).toContain('id="join"');
    expect(html).toContain('aria-labelledby="join-q"');
  });

  it("renders answer links as real links", () => {
    expect(html).toContain('<a href="/join"');
    expect(html).toContain(">Join the Guild</a>");
    expect(html).toContain('<a href="/breweries"');
  });

  it("escapes the ampersand in region names", () => {
    const h = renderToStaticMarkup(
      createElement(FaqList, { items: buildFaq({ breweries: 2, mobile: 0, affiliates: 0, regions: ["Riverside & Corona"], joinOpen: false }) }),
    );
    expect(h).toContain("Riverside &amp; Corona");
  });
});
