import { describe, expect, it } from "vitest";
import { AMENITIES, amenitiesFromGoogle, amenityLabels, cleanAmenities, isAmenityKey } from "./amenities";

describe("AMENITIES", () => {
  it("the ten amenities, in order, with their labels", () => {
    expect(AMENITIES.map((a) => `${a.key}:${a.label}`)).toEqual([
      "dogs:Dog-friendly",
      "kids:Family-friendly",
      "patio:Outdoor patio",
      "live_music:Live music",
      "beer_to_go:Beer to go",
      "accessible:Wheelchair accessible",
      "food_trucks:Food trucks often",
      "games:Games & trivia",
      "na_options:Non-alcoholic options",
      "event_space:Private event space",
    ]);
  });

  it("isAmenityKey", () => {
    expect(isAmenityKey("dogs")).toBe(true);
    expect(isAmenityKey("kitchen")).toBe(false);
    expect(isAmenityKey(3)).toBe(false);
  });
});

describe("cleanAmenities", () => {
  it("keeps known keys once, in list order", () => {
    expect(cleanAmenities(["patio", "dogs", "nope", "patio", 7])).toEqual(["dogs", "patio"]);
  });
  it("anything that isn't a list is empty", () => {
    expect(cleanAmenities(null)).toEqual([]);
    expect(cleanAmenities("dogs")).toEqual([]);
  });
});

describe("amenitiesFromGoogle", () => {
  it("maps the five fields Google knows, only when true", () => {
    expect(
      amenitiesFromGoogle({
        id: "p",
        allowsDogs: true,
        goodForChildren: true,
        outdoorSeating: true,
        liveMusic: true,
        accessibilityOptions: { wheelchairAccessibleEntrance: true },
      }),
    ).toEqual(["dogs", "kids", "patio", "live_music", "accessible"]);
  });

  it("false or missing means no suggestion; takeout never suggests beer to go", () => {
    expect(
      amenitiesFromGoogle({ id: "p", allowsDogs: false, outdoorSeating: true, takeout: true } as never),
    ).toEqual(["patio"]);
    expect(amenitiesFromGoogle({ id: "p" })).toEqual([]);
  });
});

describe("amenityLabels", () => {
  it("Kitchen first when on, then the confirmed amenities in list order", () => {
    expect(amenityLabels(["patio", "dogs"], true)).toEqual(["Kitchen", "Dog-friendly", "Outdoor patio"]);
    expect(amenityLabels([], false)).toEqual([]);
    expect(amenityLabels(["bogus" as never], false)).toEqual([]);
  });
});
