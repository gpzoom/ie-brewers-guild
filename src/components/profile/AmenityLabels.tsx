import { amenityLabels } from "@/lib/members/amenities";

/**
 * The brewery's confirmed amenities, as a row of small labels under the
 * opening hours (owner, 2026-12-01). "Kitchen" comes from the kitchen switch.
 * Nothing confirmed: nothing shown.
 */
export function AmenityLabels({ amenities, hasKitchen }: { amenities: readonly string[] | undefined; hasKitchen: boolean }) {
  const labels = amenityLabels(amenities ?? [], hasKitchen);
  if (labels.length === 0) return null;
  return (
    <ul aria-label="Amenities" className="flex flex-wrap gap-1.5">
      {labels.map((label) => (
        <li
          key={label}
          className="rounded-full border border-canvas-border bg-white px-2.5 py-1 text-[12px] font-medium text-ink lg:text-[13px]"
        >
          {label}
        </li>
      ))}
    </ul>
  );
}
