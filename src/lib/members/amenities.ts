import type { GooglePlaceDetails } from "@/lib/google/place-profile";

/**
 * Brewery amenities (docs/superpowers/specs/2026-12-01-brewery-amenities-design.md).
 * Owner, 2026-12-01: breweries fill these in; Google pre-ticks what it knows;
 * nothing is public until someone from the brewery saves. Keys are stored in
 * members.amenities (public) and members.amenity_suggestions (never public);
 * the database checks the same ten keys.
 */

export const AMENITIES = [
  { key: "dogs", label: "Dog-friendly" },
  { key: "kids", label: "Family-friendly" },
  { key: "patio", label: "Outdoor patio" },
  { key: "live_music", label: "Live music" },
  { key: "beer_to_go", label: "Beer to go" },
  { key: "accessible", label: "Wheelchair accessible" },
  { key: "food_trucks", label: "Food trucks often" },
  { key: "games", label: "Games & trivia" },
  { key: "na_options", label: "Non-alcoholic options" },
  { key: "event_space", label: "Private event space" },
] as const;

export type AmenityKey = (typeof AMENITIES)[number]["key"];

const KEYS: readonly string[] = AMENITIES.map((a) => a.key);

export function isAmenityKey(value: unknown): value is AmenityKey {
  return typeof value === "string" && KEYS.includes(value);
}

/** Known keys only, each once, in the list's order. */
export function cleanAmenities(keys: unknown): AmenityKey[] {
  if (!Array.isArray(keys)) return [];
  const set = new Set(keys.filter(isAmenityKey));
  return AMENITIES.map((a) => a.key).filter((k) => set.has(k));
}

/**
 * What Google's listing suggests. Google's "takeout" means food orders, so
 * "Beer to go" is never suggested from it.
 */
export function amenitiesFromGoogle(place: GooglePlaceDetails): AmenityKey[] {
  const keys: AmenityKey[] = [];
  if (place.allowsDogs === true) keys.push("dogs");
  if (place.goodForChildren === true) keys.push("kids");
  if (place.outdoorSeating === true) keys.push("patio");
  if (place.liveMusic === true) keys.push("live_music");
  if (place.accessibilityOptions?.wheelchairAccessibleEntrance === true) keys.push("accessible");
  return cleanAmenities(keys);
}

/** The labels a visitor sees: "Kitchen" (from the kitchen switch) first, then the confirmed amenities. */
export function amenityLabels(keys: readonly string[], hasKitchen: boolean): string[] {
  const confirmed = new Set(cleanAmenities([...keys]));
  return [...(hasKitchen ? ["Kitchen"] : []), ...AMENITIES.filter((a) => confirmed.has(a.key)).map((a) => a.label)];
}
