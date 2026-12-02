import { createServerFn } from "@tanstack/react-start";
import { redirect } from "@tanstack/react-router";
import {
  getSupabaseServerClientForRequest,
  getSupabaseServiceRoleClient,
} from "@/lib/supabase/server";
import { requirePortalMember, type PortalMember } from "@/lib/portal/portal-session.server";
import { loadDraftStatus, type DraftStatus } from "@/lib/drafts/drafts.server";
import { loadPublishGateData } from "@/lib/hours/publish-gate.server";
import { loadMemberPreviewData } from "@/lib/members/member-profile.server";
import {
  loadCompletenessData,
  loadDiscountSection,
  loadDraftSection,
  loadEventsSection,
  loadHoursSection,
  loadLogoPhotosCoverSection,
  loadMemberShell,
  loadWizardBasicsSection,
  type PortalMemberShell,
} from "@/lib/portal/section-data.server";
import { isSetupStepName, type SetupStepName } from "@/lib/portal/wizard-steps";
import type { LocationSwitcherData } from "@/lib/portal/location-groups";
import type { MemberType } from "@/lib/supabase/types";
import {
  anotherLocationIsSetUp,
  loadSharedLook,
  type SharedLook,
} from "@/lib/portal/shared-look";

/**
 * The setup wizard's server side (plan phase 4). Every function here
 * resolves the member from the SESSION with requirePortalMember -- the
 * browser never says which member it's working on -- and then reads or
 * writes through the signed-in session client, so the SQL functions and
 * RLS still make the real permission decisions (confirm_member_type and
 * complete_member_setup allow only the owner, a full editor or a Guild
 * admin; the draft functions check the role per section).
 *
 * A Photos & events editor never gets the wizard: they're sent to /portal.
 */

async function requireWizardMember(): Promise<PortalMember> {
  const member = await requirePortalMember();
  if (member.role === "media_events") {
    throw redirect({ href: "/portal" });
  }
  // An applicant or a declined applicant is never in the wizard (its SQL
  // refuses them anyway); /portal sends them to /join/finish or the
  // "isn't active" card.
  if (
    member.destination.kind === "join-finish" ||
    member.destination.kind === "inactive" ||
    member.destination.kind === "suspended"
  ) {
    throw redirect({ href: "/portal" });
  }
  return member;
}

export type PortalSetupShell = PortalMemberShell & {
  switcher: LocationSwitcherData | null;
  /** The one-manager business's shared look; null for everyone else. */
  sharedLook: SharedLook | null;
  /**
   * Another location of this business has finished setup (so this one starts
   * from its basics and links, prefill_location_setup), or the viewer is a
   * location manager who can't change the shared look. Either way the setup
   * skips the shared-look steps.
   */
  shortSetup: boolean;
};

/**
 * The /portal/setup layout's beforeLoad: who's signed in, which business,
 * their role, the member's type and setup state (for the step gatekeeping
 * and the "Step N of M" line), and the draft status for the save/publish
 * UI. Runs on every navigation inside the wizard, so a removed link or an
 * ended impersonation takes effect on the next step.
 */
export const getPortalSetupShell = createServerFn({ method: "GET" }).handler(
  async (): Promise<PortalSetupShell> => {
    const member = await requireWizardMember();
    const supabase = await getSupabaseServerClientForRequest();
    const service = await getSupabaseServiceRoleClient();
    // In the portal a Guild admin is always editing as the member, so
    // impersonating means Guild admin; otherwise the viewer is a member.
    const sharedLook = await loadSharedLook(service, member.memberId, {
      userId: member.userId,
      isGuildAdmin: member.isImpersonating,
    });
    let shortSetup = false;
    if (sharedLook) {
      const { otherSetUp, setupCompleted } = await anotherLocationIsSetUp(service, member.memberId);
      // A location manager can't change the shared look, so their setup
      // skips it even before another location is set up (spec, Setup).
      shortSetup = otherSetUp || !sharedLook.canChange;
      if (otherSetUp && !setupCompleted) {
        // Before the draft status is read, so the first screen shows the
        // copied basics and links. It copies once (a no-op after that).
        // Best-effort: setup still works from an empty draft.
        try {
          const { error } = await supabase.rpc("prefill_location_setup", {
            p_member_id: member.memberId,
          });
          if (error) console.error("getPortalSetupShell: prefill_location_setup failed", error);
        } catch (err) {
          console.error("getPortalSetupShell: prefill_location_setup failed", err);
        }
      }
    }
    let memberShell = await loadMemberShell(supabase, member);
    if (shortSetup && !memberShell.typeConfirmed) {
      // Short setup has no Welcome step to press Get started on, so confirm
      // the current type here -- the member is never stuck (rare: siblings
      // normally inherit a confirmed type). Best-effort, like the prefill.
      try {
        await confirmMemberType(supabase, member.memberId, memberShell.memberType);
        memberShell = await loadMemberShell(supabase, member);
      } catch (err) {
        console.error("getPortalSetupShell: couldn't confirm the member type", err);
      }
    }
    return {
      ...memberShell,
      switcher: member.switcher,
      sharedLook,
      shortSetup,
    };
  },
);

/** What one wizard step's editors start from. */
export type SetupStepData =
  | { step: "welcome" | "live" }
  | ({ step: "basics" } & Awaited<ReturnType<typeof loadWizardBasicsSection>>)
  | ({ step: "links" | "theme" } & Awaited<ReturnType<typeof loadDraftSection>>)
  | ({ step: "logo-cover" } & Awaited<ReturnType<typeof loadLogoPhotosCoverSection>>)
  | ({ step: "hours" } & Awaited<ReturnType<typeof loadHoursSection>>)
  | ({ step: "events" } & Awaited<ReturnType<typeof loadEventsSection>>)
  | ({ step: "discount" } & Awaited<ReturnType<typeof loadDiscountSection>>)
  | ({ step: "review" } & Awaited<ReturnType<typeof loadCompletenessData>>)
  | ({ step: "preview" } & Awaited<ReturnType<typeof loadMemberPreviewData>>)
  | {
      step: "publish";
      gate: Awaited<ReturnType<typeof loadPublishGateData>>;
      draftStatus: DraftStatus;
    };

/**
 * One wizard step's data, for the member resolved from the session. Only
 * the step name comes from the browser.
 */
export const getPortalStepData = createServerFn({ method: "GET" })
  .inputValidator((data: { step: string }) => {
    if (!isSetupStepName(data?.step)) throw new Error("Unknown setup step.");
    return { step: data.step as SetupStepName };
  })
  .handler(async ({ data }): Promise<SetupStepData> => {
    const member = await requireWizardMember();
    const supabase = await getSupabaseServerClientForRequest();
    const id = member.memberId;
    switch (data.step) {
      case "welcome":
      case "live":
        return { step: data.step };
      case "basics":
        return { step: "basics", ...(await loadWizardBasicsSection(supabase, id)) };
      case "links":
      case "theme":
        return { step: data.step, ...(await loadDraftSection(supabase, id)) };
      case "logo-cover":
        return { step: "logo-cover", ...(await loadLogoPhotosCoverSection(supabase, id)) };
      case "hours":
        return { step: "hours", ...(await loadHoursSection(supabase, id)) };
      case "events":
        return { step: "events", ...(await loadEventsSection(supabase, id)) };
      case "discount":
        return { step: "discount", ...(await loadDiscountSection(supabase, id)) };
      case "review":
        return { step: "review", ...(await loadCompletenessData(supabase, id)) };
      case "preview":
        return { step: "preview", ...(await loadMemberPreviewData(id)) };
      case "publish": {
        const [gate, draftStatus] = await Promise.all([
          loadPublishGateData(supabase, id),
          loadDraftStatus(supabase, id),
        ]);
        return { step: "publish", gate, draftStatus };
      }
    }
  });

/**
 * confirm_member_type sets the type, stamps who confirmed it and when,
 * locks it for the member, and writes the audit row against the real actor
 * (even a Guild admin editing as them).
 */
async function confirmMemberType(
  supabase: Awaited<ReturnType<typeof getSupabaseServerClientForRequest>>,
  memberId: string,
  memberType: MemberType,
) {
  const { data: result, error } = await supabase.rpc("confirm_member_type", {
    p_member_id: memberId,
    p_new_type: memberType,
  });
  if (error || !result) throw new Error(error?.message || "Couldn't confirm your type — try again.");
  return result as { old_type: MemberType; new_type: MemberType; changed: boolean };
}

/**
 * Welcome's "Get started": confirms the type the Guild chose, read
 * server-side (the member can't pick another -- there's no confirm step; a wrong type goes through
 * Request a type change after setup).
 */
export const confirmPortalMemberType = createServerFn({ method: "POST" }).handler(async () => {
  const member = await requireWizardMember();
  const supabase = await getSupabaseServerClientForRequest();
  // The type comes from the database, never the browser: while unconfirmed,
  // confirm_member_type would accept any type. Already confirmed (a stale
  // tab, or confirmed elsewhere) is a success with nothing to do.
  const { data: row, error } = await supabase
    .from("members")
    .select("member_type, type_confirmed_at")
    .eq("id", member.memberId)
    .single();
  if (error || !row) throw new Error(error?.message || "Couldn't confirm your type — try again.");
  const current = row as { member_type: MemberType; type_confirmed_at: string | null };
  if (current.type_confirmed_at !== null) return { memberType: current.member_type, changed: false };
  const parsed = await confirmMemberType(supabase, member.memberId, current.member_type);
  return { memberType: parsed.new_type, changed: parsed.changed };
});

/**
 * Wizard step 2's Continue: complete_member_setup checks the type is
 * confirmed and the DRAFT has a business name and city, then sets
 * setup_completed_at once. Its error messages are written for people
 * ("Add your city to continue.") and are passed straight through.
 */
export const completePortalSetup = createServerFn({ method: "POST" }).handler(async () => {
  const member = await requireWizardMember();
  const supabase = await getSupabaseServerClientForRequest();
  const { error } = await supabase.rpc("complete_member_setup", { p_member_id: member.memberId });
  if (error) throw new Error(error.message || "Couldn't finish setup — try again.");
  return { ok: true as const };
});
