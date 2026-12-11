import type { LocationSwitcherData } from "@/lib/portal/location-groups";
import { createServerFn } from "@tanstack/react-start";
import { redirect } from "@tanstack/react-router";
import {
  getSupabaseServerClientForRequest,
  getSupabaseServiceRoleClient,
} from "@/lib/supabase/server";
import { requirePortalMember } from "@/lib/portal/portal-session.server";
import { loadPublishGateData, type PublishGateData } from "@/lib/hours/publish-gate.server";
import { loadMemberPreviewData } from "@/lib/members/member-profile.server";
import {
  loadBasicsSection,
  loadCompletenessData,
  loadDiscountSection,
  loadDraftSection,
  loadEventsSection,
  loadFoodSection,
  loadJobsSection,
  loadLogoPhotosCoverSection,
  loadMemberShell,
  type PortalMemberShell,
} from "@/lib/portal/section-data.server";
import { emptySections, type SectionCompleteness } from "@/lib/portal/section-completeness";
import {
  canOpenPortalSection,
  isPortalSection,
  type PortalSection,
} from "@/lib/portal/portal-sections";
import { loadMarketplaceSection } from "@/lib/marketplace/marketplace.server";
import { supabasePeopleStore } from "@/lib/portal/people-store.server";
import { loadPeople } from "@/lib/portal/people";
import { actorFor } from "@/lib/portal/portal-people.server";
import { loadSharedLook, type SharedLook } from "@/lib/portal/shared-look";
import {
  loadConflictEventIds,
  loadMemberNotifications,
  loadNotificationSummary,
} from "@/lib/notifications/portal.server";
import type { NotificationSummary } from "@/lib/notifications/portal-view";
import { countUnreadAnnouncements } from "@/lib/notifications/announcements-load.server";
import { currentPushSite } from "@/lib/push/push-store.server";

/**
 * The portal's server side (plan phase 5): /portal/[section] once setup is
 * done. Like the wizard, every function resolves the member from the
 * SESSION (requirePortalMember) -- the browser only ever names a section --
 * and reads through the signed-in session client, so RLS and the SQL
 * functions keep making the real permission decisions. Who may open which
 * section is decided by canOpenPortalSection (portal-sections.ts), here and
 * in the routes.
 */

export type PortalShell = PortalMemberShell & {
  /** The viewer is the business manager of a handed-off location; the sidebar and route use it to open People. */
  isBusinessManager: boolean;
  publishGate: PublishGateData;
  switcher: LocationSwitcherData | null;
  canSwitchBusiness: boolean;
  /** The one-manager business's shared look; null for everyone else. */
  sharedLook: SharedLook | null;
  /**
   * The "Finish your profile" card: the sections still empty, for the owner
   * and full editors; null for a Photos & events editor, who can't fill
   * most of them.
   */
  emptySections: SectionCompleteness[] | null;
  /** The Notifications menu count and the banner on every portal screen. */
  notifications: NotificationSummary;
};

/**
 * The portal layout's beforeLoad. While setup isn't done, an owner or full
 * editor goes back to /portal, which sends them into the wizard; a Photos &
 * events editor always gets the portal (never the wizard).
 */
export const getPortalShell = createServerFn({ method: "GET" }).handler(
  async (): Promise<PortalShell> => {
    const member = await requirePortalMember();
    if (member.role !== "media_events" && member.destination.kind === "wizard") {
      throw redirect({ href: "/portal" });
    }
    // An applicant (-> /join/finish) or a declined applicant (-> "isn't
    // active") never gets the portal; /portal sends each to the right place.
    if (
      member.destination.kind === "join-finish" ||
      member.destination.kind === "inactive" ||
      member.destination.kind === "suspended"
    ) {
      throw redirect({ href: "/portal" });
    }
    const supabase = await getSupabaseServerClientForRequest();
    const service = await getSupabaseServiceRoleClient();
    const [shell, publishGate, completeness, sharedLook, summary, unreadAnnouncements] = await Promise.all([
      loadMemberShell(supabase, member),
      loadPublishGateData(supabase, member.memberId),
      member.role === "media_events"
        ? Promise.resolve(null)
        : loadCompletenessData(supabase, member.memberId),
      // In the portal a Guild admin is always editing as the member, so
      // impersonating means Guild admin; otherwise the viewer is a member.
      loadSharedLook(service, member.memberId, {
        userId: member.userId,
        isGuildAdmin: member.isImpersonating,
      }),
      loadNotificationSummary(supabase, member.memberId),
      // Guild announcements: only the member's own (a Guild admin editing as them has no read marks).
      member.isImpersonating
        ? Promise.resolve(0)
        : currentPushSite().then((site) => countUnreadAnnouncements(member.memberId, member.userId, site)),
    ]);
    const notifications = { ...summary, unreadAnnouncements };
    return {
      ...shell,
      isBusinessManager: member.isBusinessManager,
      publishGate,
      switcher: member.switcher,
      canSwitchBusiness: member.canSwitchBusiness,
      sharedLook,
      notifications,
      emptySections: completeness
        ? emptySections(completeness.draft.data, {
            memberType: shell.memberType,
            typeConfirmed: shell.typeConfirmed,
            eventCount: completeness.eventCount,
            hasCalendarConnection: completeness.hasCalendarConnection,
          })
        : null,
    };
  },
);

/**
 * /portal/preview: the same draft preview as /admin/preview, for the member
 * resolved from the session. loadMemberPreviewData applies what the
 * viewer's role could publish (a Photos & events editor sees the live page
 * with only their photo changes).
 */
export const getPortalPreviewData = createServerFn({ method: "GET" }).handler(async () => {
  const member = await requirePortalMember();
  // An applicant previews here too (/join/finish's "Update preview"; its
  // "Back to editing" goes to /portal, which sends them back to
  // /join/finish). A declined applicant has nothing to preview.
  if (member.destination.kind === "inactive" || member.destination.kind === "suspended") {
    throw redirect({ href: "/portal" });
  }
  return loadMemberPreviewData(member.memberId);
});

type Loaded<T extends (...args: never[]) => Promise<unknown>> = Awaited<ReturnType<T>>;

/** What one portal section's editors start from. */
export type PortalSectionData =
  | ({ section: "notifications" } & Loaded<typeof loadMemberNotifications>)
  | ({ section: "basics" } & Loaded<typeof loadBasicsSection>)
  | ({ section: "links" | "theme" } & Loaded<typeof loadDraftSection>)
  | ({ section: "logo-cover" } & Loaded<typeof loadLogoPhotosCoverSection>)
  | ({ section: "events" } & Loaded<typeof loadEventsSection> & {
      /** Events hidden from the public by an open closed-day conflict (the Events page's pill). */
      conflictEventIds: string[];
    })
  | ({ section: "food" } & Loaded<typeof loadFoodSection>)
  | ({ section: "jobs" } & Loaded<typeof loadJobsSection>)
  | { section: "marketplace"; marketplace: Awaited<ReturnType<typeof loadMarketplaceSection>> }
  | ({ section: "discount" } & Loaded<typeof loadDiscountSection>)
  | ({ section: "people" } & Loaded<typeof loadPeople>)
  | { section: "tap-card" }
  | { section: "collaborations" };

export const getPortalSectionData = createServerFn({ method: "GET" })
  .inputValidator((data: { section: string }) => {
    if (!isPortalSection(data?.section)) throw new Error("Unknown portal section.");
    return { section: data.section as PortalSection };
  })
  .handler(async ({ data }): Promise<PortalSectionData> => {
    const member = await requirePortalMember();
    const supabase = await getSupabaseServerClientForRequest();
    const id = member.memberId;

    const { data: row, error } = await supabase
      .from("members")
      .select("member_type, trail_eligible")
      .eq("id", id)
      .single();
    if (error || !row) throw new Error("Member not found.");
    if (!canOpenPortalSection(data.section, {
        role: member.role,
        memberType: row.member_type,
        isBusinessManager: member.isBusinessManager,
        trailEligible: row.trail_eligible === true,
      })) {
      throw new Error("You don't have access to that section.");
    }

    switch (data.section) {
      case "notifications":
        return { section: "notifications", ...(await loadMemberNotifications(supabase, id)) };
      case "basics":
        return {
          section: "basics",
          ...(await loadBasicsSection(supabase, await getSupabaseServiceRoleClient(), member)),
        };
      case "links":
      case "theme":
        return { section: data.section, ...(await loadDraftSection(supabase, id)) };
      case "logo-cover":
        return { section: "logo-cover", ...(await loadLogoPhotosCoverSection(supabase, id)) };
      case "events": {
        const schedule = await loadEventsSection(supabase, id);
        return {
          section: "events",
          ...schedule,
          conflictEventIds: await loadConflictEventIds(
            supabase,
            schedule.events.map((e) => e.id),
          ),
        };
      }
      case "food":
        return { section: "food", ...(await loadFoodSection(supabase, id)) };
      case "jobs":
        return { section: "jobs", ...(await loadJobsSection(supabase, id)) };
      case "marketplace":
        return { section: "marketplace", marketplace: await loadMarketplaceSection(supabase, id) };
      case "discount":
        return { section: "discount", ...(await loadDiscountSection(supabase, id)) };
      case "collaborations":
        // For now just the member preview PDF; nothing to load.
        return { section: "collaborations" };
      case "tap-card":
        // The section loads its own devices (brewery-tap-card.server.ts checks the caller again).
        return { section: "tap-card" };
      case "people": {
        // canOpenPortalSection has already checked the caller is the owner,
        // a co-owner, the business manager, or a Guild admin editing as them.
        const store = supabasePeopleStore(await getSupabaseServiceRoleClient());
        return {
          section: "people",
          ...(await loadPeople(store, id, actorFor(member), new Date(), {
            viewerIsGuildAdmin: member.isImpersonating,
          })),
        };
      }
    }
  });
