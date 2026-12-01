import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/members/amenities.server", () => ({ getMemberAmenityState: vi.fn(), saveMemberAmenities: vi.fn() }));
const { AmenitiesCardView } = await import("./AmenitiesCard");

const view = (state: { amenities: string[]; suggestions: string[]; confirmed: boolean; canConfirm: boolean }) =>
  renderToStaticMarkup(
    createElement(AmenitiesCardView, {
      state: state as never,
      ticked: new Set(state.confirmed && state.canConfirm ? state.amenities : state.suggestions) as never,
      busy: false,
      message: null,
      onToggle: () => {},
      onSave: () => {},
    }),
  );

const checked = (html: string, label: string) =>
  new RegExp(`<input[^>]*checked=""[^>]*>[^<]*<span[^>]*>${label}<`).test(html);

describe("AmenitiesCardView", () => {
  it("brewery, not confirmed yet: Google's ticks, the note, and Save", () => {
    const html = view({ amenities: [], suggestions: ["dogs", "patio"], confirmed: false, canConfirm: true });
    expect(html).toContain("Amenities");
    expect(html).toContain("Google suggests the ticked ones. Check them and save.");
    expect(checked(html, "Dog-friendly")).toBe(true);
    expect(checked(html, "Outdoor patio")).toBe(true);
    expect(checked(html, "Live music")).toBe(false);
    expect(html).toMatch(/<button[^>]*>Save<\/button>/);
  });

  it("brewery, nothing suggested: tick what applies", () => {
    const html = view({ amenities: [], suggestions: [], confirmed: false, canConfirm: true });
    expect(html).toContain("Tick what applies, then save.");
  });

  it("brewery, confirmed: its own ticks, saved as you go, no Save button", () => {
    const html = view({ amenities: ["live_music"], suggestions: ["dogs"], confirmed: true, canConfirm: true });
    expect(checked(html, "Live music")).toBe(true);
    expect(checked(html, "Dog-friendly")).toBe(false);
    expect(html).toContain("Changes save as you tick.");
    expect(html).not.toMatch(/<button[^>]*>Save<\/button>/);
  });

  it("Guild admin: suggestions only, says so", () => {
    const html = view({ amenities: ["patio"], suggestions: ["dogs"], confirmed: true, canConfirm: false });
    expect(html).toContain("Your ticks are suggestions. They go public when the brewery saves them.");
    expect(checked(html, "Dog-friendly")).toBe(true);
    expect(html).toMatch(/<button[^>]*>Save suggestions<\/button>/);
    expect(html).toContain("Public now: Outdoor patio");
  });

  it("all ten amenities are offered", () => {
    const html = view({ amenities: [], suggestions: [], confirmed: false, canConfirm: true });
    expect((html.match(/type="checkbox"/g) ?? []).length).toBe(10);
  });
});
