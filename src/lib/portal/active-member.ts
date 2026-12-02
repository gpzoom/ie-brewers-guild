import type { PortalDestination } from "@/lib/portal/portal-destination";
import type { MemberStatus } from "@/lib/supabase/types";

/**
 * Join the Guild: an applicant (status "applied") or a declined applicant
 * may only use /join/finish. Every member-side action outside it that
 * could reach other people or the Guild -- People (invites send email from
 * the Guild's domain), type-change requests -- refuses them with this
 * check, server-side, whatever the browser calls.
 */

export const APPLICATION_NOT_ACTIVE_MESSAGE =
  "This isn't available while your application is being reviewed.";

export const SUSPENDED_MESSAGE = "This isn't available while your membership is suspended.";

/** Throws a friendly error for an applicant, a declined applicant or a suspended member. */
export function assertActiveMember(member: { destination: PortalDestination }): void {
  if (member.destination.kind === "join-finish" || member.destination.kind === "inactive") {
    throw new Error(APPLICATION_NOT_ACTIVE_MESSAGE);
  }
  if (member.destination.kind === "suspended") throw new Error(SUSPENDED_MESSAGE);
}

/** Statuses /admin's member session sends to /portal (which shows the right card). */
export function isLockedOutStatus(status: MemberStatus | null | undefined): boolean {
  return isApplicationStatus(status) || status === "suspended";
}

/**
 * The same rule from a raw status, for /admin's member session (which has
 * no portal destination): applied and declined members are sent to /portal.
 */
export function isApplicationStatus(status: MemberStatus | null | undefined): boolean {
  return status === "applied" || status === "declined";
}
