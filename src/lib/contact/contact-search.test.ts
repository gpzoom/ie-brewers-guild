import { describe, expect, it } from "vitest";
import { parseContactSearch } from "./contact-search";

describe("parseContactSearch", () => {
  it("keeps about=membership (the Membership questions page's Ask us link)", () => {
    expect(parseContactSearch({ about: "membership" })).toEqual({ about: "membership" });
  });

  it("ignores anything else, so a made-up link can't tag a message as a membership lead", () => {
    expect(parseContactSearch({ about: "press" })).toEqual({});
    expect(parseContactSearch({ about: ["membership"] })).toEqual({});
    expect(parseContactSearch({})).toEqual({});
  });
});
