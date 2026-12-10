/**
 * The canonical shape of every transactional email this build sends (spec,
 * "Transactional email"). This is the single source of truth for
 * TransactionalEmailPayload -- send.ts (Task 4) imports and re-exports it
 * rather than declaring its own copy, so every existing call site
 * (creator-upload.server.ts, hours-stale-cron.server.ts,
 * invite-member.server.ts, and this plan's own submit-contact-form.server.ts)
 * keeps importing the type from "@/lib/email/send" unchanged.
 *
 * This module does no I/O and is safe to import from a client component
 * (src/routes/contact.tsx does, for GUILD_NOTIFICATION_EMAIL) as well as
 * from server-only code.
 */
import type { MemberType } from "@/lib/supabase/types";
import { DUES_AMOUNT, DUES_REFUND_NOTE, MEMBERSHIP_DUES_URL } from "@/lib/join/dues";

export type TransactionalEmailPayload =
  | { trigger: "creator_upload_pending"; memberId: string; assetId: string; creatorName: string | null }
  | { trigger: "hours_stale"; memberId: string; confirmUrl: string }
  | {
      trigger: "member_invited";
      memberId: string;
      email: string;
      /** The profile's business name; null falls back to "Your business". */
      businessName?: string | null;
    }
  | {
      /** Roster: one invite for a one-manager business (spec 2026-10-15). */
      trigger: "business_invited";
      businessId: string;
      businessName: string;
      locationCount: number;
      email: string;
    }
  | {
      /** Roster: a Guild admin added a location to a one-manager business; to its manager. */
      trigger: "business_location_added";
      memberId: string;
      businessName: string;
      city: string;
      email: string;
    }
  | {
      /** People: the business manager handed off one location; to the invitee. */
      trigger: "location_handoff_invited";
      memberId: string;
      businessName: string;
      city: string;
      email: string;
      managerLabel: string;
    }
  | { trigger: "contact_confirmation"; inquiryId: string; name: string; email: string; wantsMembershipInfo: boolean }
  | {
      trigger: "contact_form_submitted";
      inquiryId: string;
      name: string;
      email: string;
      phone: string | null;
      message: string | null;
      wantsMembershipInfo: boolean;
    }
  | {
      /** Portal Basics' "Request a type change": to the Guild. */
      trigger: "type_change_requested";
      memberId: string;
      memberName: string;
      currentType: MemberType;
      requestedType: MemberType;
      note: string | null;
      /** Who asked, or null when a Guild admin asked while editing as them. */
      requestedByEmail: string | null;
    }
  | {
      /** The owner's People section invited someone: to the invitee. */
      trigger: "editor_invited";
      memberId: string;
      memberName: string;
      email: string;
      role: "co_owner" | "editor" | "media_events";
      /** The owner's address, or null when a Guild admin invited while editing as them. */
      inviterEmail: string | null;
    }
  | {
      /** The super admin's Guild admins screen invited someone: to the invitee. */
      trigger: "guild_admin_invited";
      email: string;
      /** The super admin's address. */
      inviterEmail: string | null;
    }
  | {
      /** The Help button (docs/member-profiles.md, "Help button"): to the site owner. */
      trigger: "support_message";
      /** The support inbox, chosen by the server (SUPPORT_INBOX_EMAIL). */
      to: string;
      kind: "bug" | "feature";
      firstName: string;
      /** What they typed; replies go here. */
      email: string;
      message: string;
      /** The profile they were working on, from the session; null on the Guild screens or with no profile yet. */
      memberName: string | null;
      memberType: MemberType | null;
      /** The signed-in account, when it differs from what they typed. */
      accountEmail: string | null;
      /** member: the member or their editor · guild_admin: on the Guild screens · guild_admin_as_member: editing as the member. */
      senderRole: "member" | "guild_admin" | "guild_admin_as_member";
      pagePath: string;
      userAgent: string | null;
    }
  | {
      /** Sign-in help (docs/member-profiles.md, "Sign-in help"): to support@iscbrewersguild.org. */
      trigger: "signin_help";
      /** SIGNIN_HELP_INBOX_EMAIL, chosen by the server. */
      to: string;
      name: string;
      businessName: string;
      /** The address they used to sign in with. */
      previousEmail: string;
      /** Their new address; replies go here. */
      newEmail: string;
      /** Optional; empty when they left it blank. */
      note: string;
      userAgent: string | null;
    }
  | {
      /** Join the Guild: a new application, to the Guild. */
      trigger: "membership_application";
      memberId: string;
      businessName: string;
      memberType: MemberType;
      city: string;
      email: string;
      /** The email already had a login, so the application wasn't linked to it (ruling R10). */
      existingLogin: boolean;
    }
  | {
      /** Scan Pass: a brewery sent a loyalty offer (or a change) for approval; to the Guild. */
      trigger: "tap_card_offer_submitted";
      memberId: string;
      businessName: string;
      /** "Visit 2" or "Every 3 visits". */
      label: string;
      reward: string;
      terms: string;
      /** True when an approved offer already exists and this is a change to it. */
      change: boolean;
    }
  | {
      /** Beer Trail: a member checked "Beer Trail stop" on its Scan Pass page; to the Guild. */
      trigger: "beer_trail_joined";
      memberId: string;
      businessName: string;
      city: string | null;
      /** False: on the trail, but not on the map until the profile is published. */
      published: boolean;
    }
  | {
      /** Join the Guild: the applicant added details to a pending application; to the Guild. */
      trigger: "application_details_added";
      memberId: string;
      businessName: string;
    }
  | {
      /**
       * Join the Guild: "we got your application — next, pay your dues"; to the
       * applicant. (Named for its old job: it once carried a one-time draft link.
       * Since 2026-12-07 dues come first, and the profile is reached by signing in.)
       */
      trigger: "join_draft_link";
      email: string;
      businessName: string;
    }
  | {
      /** Join the Guild: the Guild pressed Approve; the page is a Draft for the applicant to finish and publish. */
      trigger: "join_application_approved";
      memberId: string;
      businessName: string;
      email: string;
    }
  | {
      /** Join the Guild: the application was approved and the page is live; to the applicant. */
      trigger: "application_approved";
      memberId: string;
      businessName: string;
      email: string;
      profileUrl: string;
    }
  | {
      /** Inland Scan Pass: a card was activated; to the holder. */
      trigger: "tap_card_welcome";
      email: string;
      name: string;
      cardUrl: string;
    }
  | {
      /** Inland Scan Pass: the one-time sign-in link; to the holder. */
      trigger: "tap_card_signin_link";
      email: string;
      link: string;
      /** The 6-digit code that does the same as the link (typed in anywhere). */
      code: string;
    };

/** replyTo: where hitting Reply goes, when it isn't the sender's no-reply address. */
export type EmailContent = { subject: string; html: string; text: string; replyTo?: string };

/**
 * The Guild's real, currently-used contact inbox (confirmed against
 * src/components/site/UnderConstruction.tsx's existing mailto: link this
 * session). A single named constant, not repeated inline, so it's
 * trivially correctable in one place if this guess is ever wrong --
 * reused by send.ts's recipient resolution (Task 3) and by contact.tsx's
 * own on-page display (Task 6).
 */
export const GUILD_NOTIFICATION_EMAIL = "iscbrewersguild@gmail.com";

/**
 * Where the live site's Guild notices go (contact form, applications, type
 * changes, Beer Trail offers and joins). Owner's request, 2026-12-10: moved
 * off the public Gmail, which stays the address shown to visitors.
 */
export const GUILD_NOTICES_EMAIL = "support@iscbrewersguild.org";

/**
 * Where Guild notifications go when they're sent from the STAGING site
 * (owner's request, 2026-09-26), so testing never lands in the real Guild
 * inbox. The public contact address shown on the site is unchanged.
 */
export const STAGING_GUILD_NOTIFICATION_EMAIL = "boblelle77+iscadmin@gmail.com";
const STAGING_HOST = "ie-brewers-guild-staging.boblelle77.workers.dev";

/**
 * Where the Help button's messages go (owner's request, 2026-09-27), unless
 * the Worker's SUPPORT_INBOX_EMAIL variable names another address.
 */
export const DEFAULT_SUPPORT_INBOX_EMAIL = "boblelle77@gmail.com";

export function isStagingSite(siteUrl: string | null): boolean {
  if (!siteUrl) return false;
  try {
    return new URL(siteUrl).hostname === STAGING_HOST;
  } catch {
    return false;
  }
}

/**
 * The Guild inbox for the site an email is being sent from: the staging
 * inbox for the staging Worker, the Guild notices inbox for everything else
 * (production, local dev, and sends with no request such as the cron).
 */
export function guildInboxFor(siteUrl: string | null): string {
  if (!siteUrl) return GUILD_NOTICES_EMAIL;
  try {
    return new URL(siteUrl).hostname === STAGING_HOST ? STAGING_GUILD_NOTIFICATION_EMAIL : GUILD_NOTICES_EMAIL;
  } catch {
    return GUILD_NOTICES_EMAIL;
  }
}

/**
 * Where a reply to the Member invited email goes (owner, 2026-10-15): the
 * webmaster for now, info@ once that address is set up. The sending
 * address, notifications@mail..., has no inbox.
 */
export const MEMBER_INVITE_REPLY_TO = "webmaster@iscbrewersguild.org";

/**
 * Reply on a Guild notice goes to the person it's about (owner, 2026-12-06):
 * the sending address has no inbox. Skipped for an address that could be read
 * as several (comma, semicolon, quotes, angle brackets), so an odd address can
 * never make the Guild's own notice fail to send.
 */
function replyToPerson(email: string): { replyTo?: string } {
  return /^[^\s@,;<>"]+@[^\s@,;<>"]+$/.test(email) ? { replyTo: email } : {};
}

/** The Guild's real domain, confirmed against the spec and this session's own research. */
export const SITE_URL = "https://iscbrewersguild.org";

/** The Guild's full name, and the short form the site header/footer use. */
export const ORG_NAME = "Inland Southern California Brewers Guild";
export const ORG_SHORT_NAME = "ISC Brewers Guild";

/**
 * The site origin an email's links should point at: the site that sent the
 * email, so an invite sent from staging links back to staging rather than
 * to production (which may not have the page yet). Only the Guild's own
 * hosts are honored -- the production domain, this account's
 * workers.dev deployments (production and staging), and local dev --
 * anything else, or no request at all (e.g. the hours-stale cron), falls
 * back to SITE_URL, so a link in an email can never point somewhere else.
 */
export function resolveEmailSiteUrl(requestUrl: string | null): string {
  if (!requestUrl) return SITE_URL;
  let url: URL;
  try {
    url = new URL(requestUrl);
  } catch {
    return SITE_URL;
  }
  const host = url.hostname;
  const isOwnHost =
    (url.protocol === "https:" &&
      (host === "iscbrewersguild.org" || host === "www.iscbrewersguild.org" || host.endsWith(".boblelle77.workers.dev"))) ||
    host === "localhost" ||
    host === "127.0.0.1";
  return isOwnHost ? url.origin : SITE_URL;
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function wrapHtml(paragraphs: string[]): string {
  return `<div style="font-family: sans-serif; font-size: 15px; line-height: 1.6; color: #241F1A;">${paragraphs
    .map((paragraph) => `<p>${paragraph}</p>`)
    .join("\n")}</div>`;
}

const SUPPORT_SENDER_LABEL = {
  member: "Member or their editor",
  guild_admin: "Guild admin",
  guild_admin_as_member: "Guild admin, editing as this member",
} as const;

/** How the email names each member type (same words as the type cards' short names). */
const MEMBER_TYPE_EMAIL_LABEL: Record<MemberType, string> = {
  producer: "Producer",
  mobile: "Mobile member",
  allied: "Affiliate Member",
};

/**
 * The homepage as plain text for an email: the staging site and local dev
 * name themselves, and every live-site address (www, the production
 * workers.dev host) names the Guild's real domain.
 */
function homepageLabel(siteUrl: string): string {
  const own = siteUrl.replace(/^https?:\/\//, "");
  if (isStagingSite(siteUrl)) return own;
  try {
    const host = new URL(siteUrl).hostname;
    if (host === "localhost" || host === "127.0.0.1") return own;
  } catch {
    // Fall through to the real domain.
  }
  return SITE_URL.replace(/^https?:\/\//, "");
}

/**
 * The Member and Business invite emails (owner's wording, 2026-10-19).
 * `shared` is the business invite's extra sentence about the shared look.
 */
function inviteEmail(
  siteUrl: string,
  parts: { subject: string; intro: string; profile: "profile" | "profiles"; shared?: string },
): EmailContent {
  const signInUrl = `${siteUrl}/signin?next=/portal`;
  const howTo =
    "Sign in anytime using the email address this message was sent to. The sign-in page has links to our " +
    `Member Guides showing you exactly how to complete your ${parts.profile}. It should take less than ` +
    "10 minutes once you've got all your photos and information gathered.";
  const linkLabel = "Here's the sign-in link:";
  // Owner's wording, 2026-11-02. The homepage stays plain text so the email
  // keeps its one link, and the live site always names its real domain
  // (owner, 2026-11-02), whichever of its addresses the admin was on.
  const homepage = homepageLabel(siteUrl);
  const portalLink =
    `You can always login to your account by going to the "Member Portal" link at the bottom-right of the homepage: ${homepage}`;
  const help = "If you have any questions or get stuck, just reply to this email and we'll get you sorted out.";
  const closing = `We look forward to seeing your ${parts.profile} live on the website.`;
  const before = [parts.intro, howTo];
  const after = [portalLink, ...(parts.shared ? [parts.shared] : []), help, closing];
  return {
    subject: parts.subject,
    replyTo: MEMBER_INVITE_REPLY_TO,
    text: [...before, `${linkLabel} ${signInUrl}`, ...after, `Cheers!\n\nThe ${ORG_NAME}`].join("\n\n"),
    html: wrapHtml([
      ...before.map(escapeHtml),
      `${linkLabel} <a href="${signInUrl}">${signInUrl}</a>`,
      ...after.map(escapeHtml),
      "Cheers!",
      escapeHtml(`The ${ORG_NAME}`),
    ]),
  };
}

export function buildEmailContent(payload: TransactionalEmailPayload, siteUrl: string = SITE_URL): EmailContent {
  switch (payload.trigger) {
    case "creator_upload_pending": {
      const attribution = payload.creatorName ? ` from ${payload.creatorName}` : "";
      const text =
        `Something is waiting for review. A file${attribution} was uploaded to your media gallery and ` +
        `needs your approval before it can appear on your profile.\n\nReview it: ${siteUrl}/admin/media`;
      return {
        subject: "Something's waiting for your review",
        text,
        html: wrapHtml([
          `Something is waiting for review. A file${escapeHtml(attribution)} was uploaded to your media ` +
            "gallery and needs your approval before it can appear on your profile.",
          `<a href="${siteUrl}/admin/media">Review it in your admin panel</a>`,
        ]),
      };
    }

    case "hours_stale": {
      const text =
        "It's been a while since you confirmed your posted hours are still accurate. Click below to " +
        `confirm them now — no sign-in needed:\n\n${payload.confirmUrl}`;
      return {
        subject: "Please confirm your hours are still accurate",
        text,
        html: wrapHtml([
          "It's been a while since you confirmed your posted hours are still accurate. Click below to " +
            "confirm them now — no sign-in needed.",
          `<a href="${payload.confirmUrl}">Confirm my hours</a>`,
        ]),
      };
    }

    case "member_invited": {
      // Owner's wording, 2026-10-19. One link only (owner, 2026-10-15):
      // fewer links reads less like bulk mail.
      const name = payload.businessName?.trim() || "Your business";
      return inviteEmail(siteUrl, {
        subject: `${name} is invited to the ${ORG_SHORT_NAME} Member Directory`,
        intro: `The ${ORG_NAME} has reserved a slot for ${name} to add your business profile to our Member Directory.`,
        profile: "profile",
      });
    }

    case "business_invited": {
      // Owner's wording, 2026-10-19.
      return inviteEmail(siteUrl, {
        subject: `${payload.businessName} is invited to the ${ORG_SHORT_NAME} Member Directory`,
        intro: `The ${ORG_NAME} has reserved slots for ${payload.businessName} to add your business profiles to our Member Directory.`,
        profile: "profiles",
        shared:
          "You'll set up the logo, cover photo and theme colors that will be shared by all locations, and then each location's own details.",
      });
    }

    case "business_location_added": {
      const signInUrl = `${siteUrl}/signin?next=/portal`;
      const sentence = `A new location, ${payload.businessName} · ${payload.city}, was added to your business.`;
      const howTo = "Sign in to set it up:";
      return {
        subject: `A new location was added to ${payload.businessName}`,
        replyTo: MEMBER_INVITE_REPLY_TO,
        text: `${sentence}\n\n${howTo}\n\n${signInUrl}`,
        html: wrapHtml([escapeHtml(sentence), `${howTo} <a href="${signInUrl}">${signInUrl}</a>`]),
      };
    }

    case "location_handoff_invited": {
      const signInUrl = `${siteUrl}/signin?next=/portal`;
      const place = `${payload.businessName} · ${payload.city}`;
      const intro = `${payload.managerLabel} asked you to manage ${place} on the ${ORG_SHORT_NAME} member directory.`;
      const howTo = `Sign in with this email address (${payload.email}) to get started. The invitation lasts 14 days.`;
      return {
        subject: `You're invited to manage ${place}`,
        replyTo: MEMBER_INVITE_REPLY_TO,
        text: `${intro}\n\n${howTo}\n\n${signInUrl}`,
        html: wrapHtml([escapeHtml(intro), `${escapeHtml(howTo)} <a href="${signInUrl}">${signInUrl}</a>`]),
      };
    }

    case "contact_confirmation": {
      const membershipLine = payload.wantsMembershipInfo
        ? " A Guild representative will be in touch to discuss membership."
        : "";
      const text = `Thank you for reaching out. We have received your submission.${membershipLine}`;
      return {
        subject: `We've received your message — ${ORG_SHORT_NAME}`,
        text,
        html: wrapHtml([`Thank you for reaching out. We have received your submission.${membershipLine}`]),
      };
    }

    case "contact_form_submitted": {
      const isMembershipLead = payload.wantsMembershipInfo;
      const lines = [
        isMembershipLead ? "MEMBERSHIP LEAD" : "General inquiry",
        `Name: ${payload.name}`,
        `Email: ${payload.email}`,
        `Phone: ${payload.phone ?? "(not given)"}`,
        `Wants membership info: ${isMembershipLead ? "Yes" : "No"}`,
        `Message: ${payload.message ?? "(no message)"}`,
      ];
      return {
        subject: `${isMembershipLead ? "[Membership Lead] " : ""}New contact form submission`,
        ...replyToPerson(payload.email),
        text: lines.join("\n"),
        html: wrapHtml(lines.map(escapeHtml)),
      };
    }

    case "type_change_requested": {
      const currentLabel = MEMBER_TYPE_EMAIL_LABEL[payload.currentType] ?? payload.currentType;
      const requestedLabel = MEMBER_TYPE_EMAIL_LABEL[payload.requestedType] ?? payload.requestedType;
      const rosterUrl = `${siteUrl}/guild/roster`;
      const sentence =
        `${payload.memberName} asked to change their member type from ${currentLabel} to ${requestedLabel}.`;
      const from = payload.requestedByEmail ? `Requested by: ${payload.requestedByEmail}` : null;
      const note = `Their note: ${payload.note ?? "(no note)"}`;
      const action =
        "Their type is locked for them, so the change is yours to make from the roster. The request is also listed under Inquiries.";
      const lines = [sentence, ...(from ? [from] : []), note, action];
      return {
        subject: `${payload.memberName} asked to change their member type`,
        text: `${lines.join("\n\n")}\n\nOpen the roster: ${rosterUrl}`,
        html: wrapHtml([...lines.map(escapeHtml), `<a href="${rosterUrl}">Open the roster</a>`]),
      };
    }

    case "guild_admin_invited": {
      const signInUrl = `${siteUrl}/signin`;
      const inviter = payload.inviterEmail ?? `The ${ORG_NAME}`;
      const intro = `${inviter} invited you to be a Guild admin on the ${ORG_SHORT_NAME} website.`;
      const what =
        "Guild admins answer inquiries, look after the member roster and edit members' profiles for them.";
      const howTo = `Sign in with this email address (${payload.email}) to accept. The invitation lasts 14 days.`;
      return {
        subject: `You're invited to be a Guild admin — ${ORG_SHORT_NAME}`,
        text: `${intro}

${what}

${howTo}

${signInUrl}`,
        html: wrapHtml([
          escapeHtml(intro),
          escapeHtml(what),
          escapeHtml(howTo),
          `<a href="${signInUrl}">Sign in</a>`,
        ]),
      };
    }

    case "editor_invited": {
      const signInUrl = `${siteUrl}/signin?next=/portal`;
      const inviter = payload.inviterEmail ?? `The ${ORG_NAME}`;
      const canEdit =
        payload.role === "co_owner"
          ? "You'll be a co-owner: you can do everything the owner can, including adding people and connecting calendars, and you'll get the Guild's emails about the profile."
          : payload.role === "media_events"
            ? "You'll be able to update its photos and its events."
            : "You'll be able to edit everything on its profile.";
      const intro = `${inviter} invited you to help with ${payload.memberName}'s profile on the ${ORG_SHORT_NAME} member directory.`;
      const howTo = `Sign in to the Member Portal with this email address (${payload.email}). The invitation lasts 14 days.`;
      return {
        subject: `You're invited to help with ${payload.memberName}'s profile`,
        text: `${intro}\n\n${canEdit}\n\n${howTo}\n\n${signInUrl}`,
        html: wrapHtml([
          escapeHtml(intro),
          escapeHtml(canEdit),
          escapeHtml(howTo),
          `<a href="${signInUrl}">Sign in to the Member Portal</a>`,
        ]),
      };
    }

    case "support_message": {
      const kindLabel = payload.kind === "bug" ? "Bug report" : "Feature request";
      const typeLabel = payload.memberType ? MEMBER_TYPE_EMAIL_LABEL[payload.memberType] ?? payload.memberType : null;
      const about = payload.memberName
        ? `${payload.memberName}${typeLabel ? ` (${typeLabel})` : ""}`
        : payload.senderRole === "guild_admin"
          ? "Guild admin screens"
          : "No profile yet";
      const staging = isStagingSite(siteUrl) ? "[Staging] " : "";
      const details = [
        `From: ${payload.firstName} <${payload.email}>`,
        ...(payload.accountEmail && payload.accountEmail.toLowerCase() !== payload.email.toLowerCase()
          ? [`Signed in as: ${payload.accountEmail}`]
          : []),
        `Who: ${SUPPORT_SENDER_LABEL[payload.senderRole]}`,
        `Profile: ${payload.memberName ?? "(none)"}${typeLabel ? ` · ${typeLabel}` : ""}`,
        `Page: ${payload.pagePath ? `${siteUrl}${payload.pagePath}` : "(unknown)"}`,
        `Device: ${payload.userAgent ?? "(unknown)"}`,
      ];
      return {
        subject: `${staging}${kindLabel}: ${about}`,
        replyTo: payload.email,
        text: `${kindLabel.toUpperCase()}\n\n${payload.message}\n\n${details.join("\n")}`,
        html: `<div style="font-family: sans-serif; font-size: 15px; line-height: 1.6; color: #241F1A;"><p><strong>${escapeHtml(
          kindLabel,
        )}</strong></p><p style="white-space: pre-wrap;">${escapeHtml(payload.message)}</p><p style="color: #6B6156; font-size: 13px;">${details
          .map(escapeHtml)
          .join("<br>")}</p></div>`,
      };
    }

    case "membership_application": {
      const rosterUrl = `${siteUrl}/guild/roster`;
      const typeLabel = MEMBER_TYPE_EMAIL_LABEL[payload.memberType] ?? payload.memberType;
      const lines = [
        `Business: ${payload.businessName}`,
        `Type: ${typeLabel}`,
        `City: ${payload.city}`,
        `Email: ${payload.email}`,
      ];
      if (payload.existingLogin) {
        lines.push(
          "This email already has a login on the site. Check that it's really them, then use Invite on the roster to link it.",
        );
      }
      return {
        subject: `[Membership Application] ${payload.businessName}`,
        ...replyToPerson(payload.email),
        text: `${lines.join("\n")}\n\nReview it: ${rosterUrl}`,
        html: wrapHtml([...lines.map(escapeHtml), `<a href="${rosterUrl}">Review it</a>`]),
      };
    }

    case "application_details_added": {
      const rosterUrl = `${siteUrl}/guild/roster`;
      const sentence = `${payload.businessName} added details to their application.`;
      return {
        subject: `${payload.businessName} added details to their application`,
        text: `${sentence}\n\nReview it: ${rosterUrl}`,
        html: wrapHtml([escapeHtml(sentence), `<a href="${rosterUrl}">Review it</a>`]),
      };
    }

    case "tap_card_offer_submitted": {
      const reviewUrl = `${siteUrl}/guild/scan-pass?tab=offers`;
      const what = payload.change ? "a change to a loyalty offer" : "a loyalty offer";
      const lines = [
        `${payload.businessName} sent ${what} for approval.`,
        `${payload.label}: ${payload.reward}`,
        ...(payload.terms ? [`Terms: ${payload.terms}`] : []),
      ];
      return {
        subject: `Scan Pass: ${payload.businessName} sent ${what} for approval`,
        text: `${lines.join("\n")}\n\nReview offers: ${reviewUrl}`,
        html: wrapHtml([...lines.map(escapeHtml), `<a href="${reviewUrl}">Review offers</a>`]),
      };
    }

    case "beer_trail_joined": {
      const rosterUrl = `${siteUrl}/guild/roster`;
      const name = payload.city ? `${payload.businessName} (${payload.city})` : payload.businessName;
      const lines = [
        `${name} joined the Beer Trail from its Scan Pass page.`,
        payload.published
          ? "It's on the Beer Trail map now."
          : "Its profile isn't published yet, so it will show on the Beer Trail map once it is.",
        "To take it off the trail, use its menu on the Roster.",
      ];
      return {
        subject: `Beer Trail: ${name} joined the trail`,
        text: `${lines.join("\n")}\n\nOpen the Roster: ${rosterUrl}`,
        html: wrapHtml([...lines.map(escapeHtml), `<a href="${rosterUrl}">Open the Roster</a>`]),
      };
    }

    case "join_draft_link": {
      const signInUrl = `${siteUrl}/signin`;
      const thanks = `Thanks for applying to the ${ORG_SHORT_NAME}, ${payload.businessName}!`;
      const dues = `Next, pay your ${DUES_AMOUNT} membership dues:`;
      return {
        subject: "We got your application — next, pay your dues",
        text: `${thanks}\n\n${dues} ${MEMBERSHIP_DUES_URL}\n${DUES_REFUND_NOTE}\n\nAfter you pay, sign in at ${signInUrl} with ${payload.email} to finish your profile.`,
        html: wrapHtml([
          escapeHtml(thanks),
          `${escapeHtml(dues)} <a href="${escapeHtml(MEMBERSHIP_DUES_URL)}">Pay on Zeffy</a><br>${escapeHtml(DUES_REFUND_NOTE)}`,
          `After you pay, sign in at <a href="${signInUrl}">${escapeHtml(signInUrl)}</a> with ${escapeHtml(payload.email)} to finish your profile.`,
        ]),
      };
    }

    case "tap_card_welcome": {
      const first = payload.name.split(" ")[0] || payload.name;
      const hi = `Hi ${first},`;
      const body = "Your Inland Scan Pass is ready. At every taproom on the trail, scan the staff QR code with your phone to record your visit and get that stop's first-beer offer. See your progress any time:";
      const trail = `The stops and their offers: ${siteUrl}/trail`;
      const legal = `The Scan Pass is covered by our Terms of Use (${siteUrl}/terms) and Privacy Policy (${siteUrl}/privacy).`;
      return {
        subject: "Your Inland Scan Pass is ready",
        text: `${hi}

${body} ${payload.cardUrl}

${trail}

${legal}`,
        html: wrapHtml([
          escapeHtml(hi),
          `${escapeHtml(body)} <a href="${escapeHtml(payload.cardUrl)}">${escapeHtml(payload.cardUrl)}</a>`,
          `The stops and their offers: <a href="${escapeHtml(`${siteUrl}/trail`)}">${escapeHtml(`${siteUrl}/trail`)}</a>`,
          escapeHtml(legal),
        ]),
      };
    }

    case "tap_card_signin_link": {
      const codeLine = `Your sign-in code: ${payload.code}`;
      const codeHelp = "Type it in on the sign-in screen.";
      const body = "Or open this link on the same phone:";
      const note = "The code and the link work once and expire in 60 minutes. If you didn't ask for them, you can ignore this email.";
      return {
        subject: `Your Inland Scan Pass sign-in code: ${payload.code}`,
        text: `${codeLine}
${codeHelp}

${body} ${payload.link}

${note}`,
        html: wrapHtml([
          `Your sign-in code: <strong style="font-size: 22px; letter-spacing: 0.15em;">${escapeHtml(payload.code)}</strong><br>${escapeHtml(codeHelp)}`,
          `${escapeHtml(body)} <a href="${escapeHtml(payload.link)}">${escapeHtml(payload.link)}</a>`,
          escapeHtml(note),
        ]),
      };
    }

    case "join_application_approved": {
      const signInUrl = `${siteUrl}/signin`;
      const intro = `Good news: the ${ORG_SHORT_NAME} approved ${payload.businessName}. However, your page isn't public yet; it's still in Draft mode.`;
      const steps =
        "add your logo and photos, check your details, then be sure to press the Publish button for it to go live to the public.";
      const after = "When your page is live, we'll email you the link.";
      return {
        subject: "You're approved — finish and publish your Guild page",
        text: `${intro}\n\nSign in at ${signInUrl} with ${payload.email}, ${steps}\n\n${after}`,
        html: wrapHtml([
          escapeHtml(intro),
          `Sign in at <a href="${signInUrl}">${escapeHtml(signInUrl)}</a> with ${escapeHtml(payload.email)}, ${escapeHtml(steps)}`,
          escapeHtml(after),
        ]),
      };
    }

    case "application_approved": {
      const signInUrl = `${siteUrl}/signin`;
      const intro = `Welcome to the ${ORG_SHORT_NAME}! ${payload.businessName} is approved and your page is live:`;
      const signIn = `Sign in any time at ${signInUrl} with ${payload.email}.`;
      // The Guild publishes a Join applicant's page, so the member never sees
      // the notice beside Publish; the welcome tells them instead.
      const termsUrl = `${siteUrl}/terms`;
      const privacyUrl = `${siteUrl}/privacy`;
      const legal = `Your membership and profile are covered by our Terms of Use (${termsUrl}) and Privacy Policy (${privacyUrl}).`;
      return {
        subject: "Welcome to the Guild — your page is live",
        text: `${intro} ${payload.profileUrl}\n\n${signIn}\n\n${legal}`,
        html: wrapHtml([
          `${escapeHtml(intro)} <a href="${escapeHtml(payload.profileUrl)}">${escapeHtml(payload.profileUrl)}</a>`,
          escapeHtml(signIn),
          `Your membership and profile are covered by our <a href="${termsUrl}">Terms of Use</a> and <a href="${privacyUrl}">Privacy Policy</a>.`,
        ]),
      };
    }

    case "signin_help": {
      const staging = isStagingSite(siteUrl) ? "[Staging] " : "";
      const lines = [
        `Name: ${payload.name}`,
        `Business: ${payload.businessName}`,
        `Used to sign in with: ${payload.previousEmail}`,
        `New email: ${payload.newEmail}`,
      ];
      const ask = "Update their sign-in email on the Guild roster, then reply to let them know.";
      const device = `Device: ${payload.userAgent ?? "(unknown)"}`;
      return {
        subject: `${staging}Sign-in help: ${payload.businessName}`,
        replyTo: payload.newEmail,
        text: `SIGN-IN HELP\n\n${lines.join("\n")}\n\n${payload.note ? `Note:\n${payload.note}\n\n` : ""}${ask}\n\n${device}`,
        html: `<div style="font-family: sans-serif; font-size: 15px; line-height: 1.6; color: #241F1A;"><p><strong>Sign-in help</strong></p><p>${lines
          .map(escapeHtml)
          .join("<br>")}</p>${
          payload.note ? `<p style="white-space: pre-wrap;">${escapeHtml(payload.note)}</p>` : ""
        }<p>${escapeHtml(ask)}</p><p style="color: #6B6156; font-size: 13px;">${escapeHtml(device)}</p></div>`,
      };
    }
  }
}
