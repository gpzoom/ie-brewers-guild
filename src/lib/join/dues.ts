/**
 * Membership dues (owner, 2026-12-07): applicants register right after they
 * submit the Join form, on the Guild's Zeffy campaign, before the Guild
 * approves them. Zeffy sends them back to /signin when they're done. The site
 * doesn't record the payment: the Guild checks Zeffy before pressing Approve.
 *
 * Free-registration promo (owner, 2026-12-10): no dues until Feb 1, 2027.
 * Applicants use coupon code FY26 on Zeffy for 100% off; the Guild sends the
 * $200 payment link in mid-January. Revisit this wording after Feb 1, 2027.
 */
export const MEMBERSHIP_DUES_URL =
  "https://www.zeffy.com/en-US/ticketing/isc-brewers-guilds-membership-signup";

export const DUES_AMOUNT = "$200";
export const DUES_COUPON_CODE = "FY26";
export const DUES_FREE_UNTIL = "February 1, 2027";

/** The big, bold lines on the Application received screen. */
export const DUES_PROMO_HEADLINE = `No dues until ${DUES_FREE_UNTIL}`;
export const DUES_PROMO_CODE_LINE = `Use code ${DUES_COUPON_CODE} on Zeffy for 100% off`;

/** When the $200 is due: thank-you screen, draft-link email and FAQ. */
export const DUES_LATER_NOTE = `Your ${DUES_AMOUNT} yearly dues are due by ${DUES_FREE_UNTIL}. We'll send you the payment link in mid-January.`;

/** Shown on the Join form, before applying. */
export const DUES_JOIN_FORM_NOTE = `Membership dues are ${DUES_AMOUNT} per calendar year. No charge until ${DUES_FREE_UNTIL}: right after you apply, you register on Zeffy with code ${DUES_COUPON_CODE} for 100% off.`;

/** The Roster's reminder above Approve. */
export const CHECK_DUES_BEFORE_APPROVING = `Check Zeffy that they registered (code ${DUES_COUPON_CODE}) before you approve.`;
