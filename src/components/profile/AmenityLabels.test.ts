import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { AmenityLabels } from "./AmenityLabels";

const render = (amenities: string[] | undefined, hasKitchen: boolean) =>
  renderToStaticMarkup(createElement(AmenityLabels, { amenities, hasKitchen }));

describe("AmenityLabels", () => {
  it("lists Kitchen and the confirmed amenities as a labeled list", () => {
    const html = render(["patio", "dogs"], true);
    expect(html).toContain('aria-label="Amenities"');
    expect(html.match(/<li/g)?.length).toBe(3);
    expect(html.indexOf("Kitchen")).toBeLessThan(html.indexOf("Dog-friendly"));
    expect(html).toContain("Outdoor patio");
  });

  it("nothing to show: renders nothing", () => {
    expect(render([], false)).toBe("");
    expect(render(undefined, false)).toBe("");
  });
});
