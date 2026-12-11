import type { MemberType } from "@/lib/supabase/types";
import { isOwnerLevel, type PortalRole } from "@/lib/portal/portal-destination";
import type { CompletenessStep } from "@/lib/portal/section-completeness";

/**
 * The portal's sections (docs/member-profiles.md, "Routes" and "People and
 * permissions"; plan phase 5). Pure, so the routes, the sidebar and the
 * tests share one definition of who sees what:
 *
 *   section      owner  co_owner  editor  media_events
 *   notifications yes   yes       yes     yes       (first in the menu; never the landing page)
 *   basics       yes    yes       yes     --
 *   logo-cover   yes    yes       yes     yes       (Logo, Photos & Cover; a Photos & events
 *                                                   editor sees its Gallery and Carousel only)
 *   events       yes    yes       yes     yes
 *   food         yes    yes       yes     --        (Producers only: the food truck calendar)
 *   links        yes    yes       yes     --
 *   jobs         yes    yes       yes     yes       (every member type: the Jobs board)
 *   tap-card     yes    yes       yes     --        (Producers on the trail only: bar devices, offer)
 *   marketplace  yes    yes       yes     --        (Producers only: classified ads between Producers)
 *   collaborations yes  yes       yes     --        (Producers only: for now the member preview PDF)
 *   discount     yes    yes       yes     --        (Affiliate Members only)
 *   theme        yes    yes       yes     --
 *   people       yes    yes       --      --        (also the business manager on a handed-off location)
 *
 * A Guild admin editing as a member acts with owner rights, so the portal
 * shell hands them the role "owner". Hiding a section here is not the
 * protection: every write is checked again in SQL or in the Worker.
 */

export const PORTAL_SECTIONS = [
  "notifications",
  "basics",
  "logo-cover",
  "events",
  "food",
  "links",
  "jobs",
  "tap-card",
  "marketplace",
  "collaborations",
  "discount",
  "theme",
  "people",
] as const;
export type PortalSection = (typeof PORTAL_SECTIONS)[number];

export function isPortalSection(value: unknown): value is PortalSection {
  return typeof value === "string" && (PORTAL_SECTIONS as readonly string[]).includes(value);
}

/** Sidebar label, and the shorter one for the phone tab strip. */
export const PORTAL_SECTION_LABELS: Record<PortalSection, { label: string; short: string }> = {
  notifications: { label: "Notifications", short: "Alerts" },
  basics: { label: "Basics & hours", short: "Basics" },
  "logo-cover": { label: "Logo, Photos & Cover", short: "Photos" },
  events: { label: "Events", short: "Events" },
  food: { label: "Food", short: "Food" },
  links: { label: "Links & contact", short: "Links" },
  jobs: { label: "Jobs", short: "Jobs" },
  "tap-card": { label: "Scan Pass", short: "Scan Pass" },
  marketplace: { label: "Marketplace", short: "Market" },
  collaborations: { label: "Collaborations", short: "Collabs" },
  discount: { label: "Discount & supplies", short: "Discount" },
  theme: { label: "Theme", short: "Theme" },
  people: { label: "People", short: "People" },
};

// Jobs: "either editor role" can post (docs/member-profiles.md, "Jobs board").
// Notifications: everyone who can change events is told (spec 2026-11-13).
const MEDIA_EVENTS_SECTIONS: readonly PortalSection[] = ["notifications", "logo-cover", "events", "jobs"];

/** Whether this viewer may open the section at all. */
export function canOpenPortalSection(
  section: PortalSection,
  viewer: { role: PortalRole; memberType: MemberType; isBusinessManager?: boolean; trailEligible?: boolean },
): boolean {
  if (section === "discount" && viewer.memberType !== "allied") return false;
  if (section === "food" && viewer.memberType !== "producer") return false;
  if (section === "marketplace" && viewer.memberType !== "producer") return false;
  if (section === "collaborations" && viewer.memberType !== "producer") return false;
  if (viewer.role === "media_events") return MEDIA_EVENTS_SECTIONS.includes(section);
  if (section === "people") return isOwnerLevel(viewer.role) || viewer.isBusinessManager === true;
  return true;
}

/** The sections this viewer sees, in sidebar order. */
export function portalSectionsFor(viewer: {
  role: PortalRole;
  memberType: MemberType;
  isBusinessManager?: boolean;
  trailEligible?: boolean;
}): PortalSection[] {
  return PORTAL_SECTIONS.filter((section) => canOpenPortalSection(section, viewer));
}

/** Sections that were renamed or merged; old links still land somewhere. */
export function legacyPortalSection(name: string): PortalSection | null {
  return name === "photos" ? "logo-cover" : null;
}

/** Where /portal (or a section the viewer can't open) lands them. */
export function firstPortalSection(role: PortalRole): PortalSection {
  return role === "media_events" ? "logo-cover" : "basics";
}

/**
 * Where each "Finish your profile" entry links. Hours live on Basics &
 * hours, except for a mobile member, whose "Where we'll be" is their
 * events (the portal has no separate hours page).
 */
export function sectionForCompletenessStep(
  step: CompletenessStep,
  memberType: MemberType,
): { section: PortalSection; hash?: string } {
  switch (step) {
    case "type":
    case "basics":
      return { section: "basics" };
    case "hours":
      return memberType === "mobile" ? { section: "events" } : { section: "basics", hash: "hours" };
    default:
      return { section: step };
  }
}
