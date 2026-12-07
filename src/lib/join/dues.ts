/**
 * Membership dues (owner, 2026-12-07): applicants pay right after they submit
 * the Join form, on the Guild's Zeffy campaign, before the Guild approves
 * them. Zeffy sends them back to /signin when they're done. The site doesn't
 * record the payment: the Guild checks Zeffy before pressing Approve.
 * A declined applicant gets a full refund (done in Zeffy).
 */
export const MEMBERSHIP_DUES_URL = "https://www.zeffy.com/en-US/ticketing/isc-brewers-guilds-membership-signup";

export const DUES_AMOUNT = "$200";

/** Shown before applying, on the thank-you screen and in the draft-link email. */
export const DUES_REFUND_NOTE = "If your application isn't approved, we'll refund your dues in full.";

/** The Roster's reminder above Approve. */
export const CHECK_DUES_BEFORE_APPROVING = `Check Zeffy that they paid their ${DUES_AMOUNT} dues before you approve.`;
