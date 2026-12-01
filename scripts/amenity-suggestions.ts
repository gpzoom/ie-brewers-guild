/**
 * One-time job: Google's amenity pre-ticks for existing breweries
 * (docs/superpowers/specs/2026-12-01-brewery-amenities-design.md).
 *
 * For every published brewery with a Google place, ask Google for its five
 * amenity hints and store them as SUGGESTIONS (members.amenity_suggestions).
 * Never touches members.amenities: nothing becomes public until the brewery
 * saves. Skips breweries that already confirmed, or already have suggestions
 * (e.g. a Guild admin's), unless --force.
 *
 * Dry run by default (prints what it would store). Run from the project root:
 *   node --env-file=.env --env-file=.dev.vars scripts/amenity-suggestions.ts
 *   node --env-file=.env --env-file=.dev.vars scripts/amenity-suggestions.ts --write
 *
 * Needs VITE_SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, GOOGLE_PLACES_API_KEY.
 * Never prints a key.
 */
import { createRequire } from "node:module";
import { AMENITIES, amenitiesFromGoogle } from "../src/lib/members/amenities.ts";

const require = createRequire(import.meta.url);
const { createClient } = require("@supabase/supabase-js");

const WRITE = process.argv.includes("--write");
const FORCE = process.argv.includes("--force");
const FIELD_MASK = "id,allowsDogs,goodForChildren,outdoorSeating,liveMusic,accessibilityOptions";

const url = process.env.VITE_SUPABASE_URL;
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
const placesKey = process.env.GOOGLE_PLACES_API_KEY;
if (!url || !serviceKey || !placesKey) {
  console.error("Missing VITE_SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY or GOOGLE_PLACES_API_KEY.");
  process.exit(1);
}

const label = (k: string) => AMENITIES.find((a) => a.key === k)?.label ?? k;
const db = createClient(url, serviceKey, { auth: { persistSession: false } });

const { data: rows, error } = await db
  .from("members")
  .select("id, business_name, city, google_place_id, amenity_suggestions, amenities_confirmed_at")
  .eq("status", "published")
  .eq("member_type", "producer")
  .not("google_place_id", "is", null)
  .order("business_name");
if (error) {
  console.error("Couldn't read members:", error.message);
  process.exit(1);
}

let stored = 0;
for (const m of rows as Array<{
  id: string;
  business_name: string;
  city: string;
  google_place_id: string;
  amenity_suggestions: string[];
  amenities_confirmed_at: string | null;
}>) {
  const name = `${m.business_name} (${m.city})`;
  if (m.amenities_confirmed_at) {
    console.log(`skip  ${name}: already confirmed`);
    continue;
  }
  if (m.amenity_suggestions.length > 0 && !FORCE) {
    console.log(`skip  ${name}: already has suggestions`);
    continue;
  }
  const res = await fetch(`https://places.googleapis.com/v1/places/${encodeURIComponent(m.google_place_id)}`, {
    headers: { "X-Goog-Api-Key": placesKey, "X-Goog-FieldMask": FIELD_MASK },
  });
  if (!res.ok) {
    console.log(`fail  ${name}: Google answered ${res.status}`);
    continue;
  }
  const keys = amenitiesFromGoogle(await res.json());
  console.log(`${WRITE ? "store" : "would"} ${name}: ${keys.length ? keys.map(label).join(", ") : "(Google knows none)"}`);
  if (WRITE && keys.length > 0) {
    const { error: upd } = await db.from("members").update({ amenity_suggestions: keys }).eq("id", m.id);
    if (upd) console.log(`fail  ${name}: ${upd.message}`);
    else stored += 1;
  }
}
console.log(WRITE ? `Stored suggestions for ${stored} breweries.` : "Dry run: nothing stored. Add --write to store.");
