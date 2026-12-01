import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/supabase/server", () => ({}));
vi.mock("@/lib/guild/audit-log.server", () => ({}));
const { toAmenityState } = await import("./amenities.server");

describe("toAmenityState", () => {
  it("reads the function's answer, keeping known keys only", () => {
    expect(
      toAmenityState({
        amenities: ["patio", "bogus"],
        suggestions: ["dogs"],
        confirmed_at: "2026-12-01T10:00:00Z",
        can_confirm: true,
      }),
    ).toEqual({ amenities: ["patio"], suggestions: ["dogs"], confirmed: true, canConfirm: true });
  });

  it("not confirmed yet, admin view", () => {
    expect(toAmenityState({ amenities: [], suggestions: [], confirmed_at: null, can_confirm: false })).toEqual({
      amenities: [],
      suggestions: [],
      confirmed: false,
      canConfirm: false,
    });
  });

  it("nothing at all", () => {
    expect(toAmenityState(null)).toEqual({ amenities: [], suggestions: [], confirmed: false, canConfirm: false });
  });
});
