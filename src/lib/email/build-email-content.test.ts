import { describe, expect, it } from "vitest";
import { MEMBERSHIP_DUES_URL } from "@/lib/join/dues";
import {
  buildEmailContent,
  GUILD_NOTICES_EMAIL,
  MEMBER_INVITE_REPLY_TO,
  ORG_NAME,
  ORG_SHORT_NAME,
  resolveEmailSiteUrl,
  SITE_URL,
} from "./build-email-content";

describe("named constants", () => {
  it("GUILD_NOTICES_EMAIL (where live Guild notices go) is support@", () => {
    expect(GUILD_NOTICES_EMAIL).toBe("support@iscbrewersguild.org");
  });

  it("SITE_URL is the Guild's real domain", () => {
    expect(SITE_URL).toBe("https://iscbrewersguild.org");
  });
});

describe("resolveEmailSiteUrl", () => {
  it("falls back to SITE_URL when there is no request (e.g. a cron run)", () => {
    expect(resolveEmailSiteUrl(null)).toBe(SITE_URL);
  });

  it("uses the staging origin for a request to the staging site", () => {
    expect(resolveEmailSiteUrl("https://ie-brewers-guild-staging.boblelle77.workers.dev/_serverFn/abc?x=1")).toBe(
      "https://ie-brewers-guild-staging.boblelle77.workers.dev",
    );
  });

  it("uses the production domain for a request to production", () => {
    expect(resolveEmailSiteUrl("https://www.iscbrewersguild.org/guild")).toBe("https://www.iscbrewersguild.org");
    expect(resolveEmailSiteUrl("https://iscbrewersguild.org/guild")).toBe("https://iscbrewersguild.org");
  });

  it("allows local development", () => {
    expect(resolveEmailSiteUrl("http://localhost:3000/guild")).toBe("http://localhost:3000");
  });

  it("never links to a host that isn't the Guild's own", () => {
    expect(resolveEmailSiteUrl("https://evil.example.com/guild")).toBe(SITE_URL);
    expect(resolveEmailSiteUrl("https://iscbrewersguild.org.evil.com/")).toBe(SITE_URL);
    expect(resolveEmailSiteUrl("https://someone-else.workers.dev/")).toBe(SITE_URL);
    expect(resolveEmailSiteUrl("http://iscbrewersguild.org/")).toBe(SITE_URL);
    expect(resolveEmailSiteUrl("not a url")).toBe(SITE_URL);
  });
});

describe("buildEmailContent: creator_upload_pending", () => {
  it("mentions the creator by name when one is given", () => {
    const content = buildEmailContent({
      trigger: "creator_upload_pending",
      memberId: "m1",
      assetId: "a1",
      creatorName: "Alex Kim",
    });
    expect(content.text).toContain("Alex Kim");
    expect(content.html).toContain("Alex Kim");
  });

  it("omits any attribution when no creator name was given", () => {
    const content = buildEmailContent({
      trigger: "creator_upload_pending",
      memberId: "m1",
      assetId: "a1",
      creatorName: null,
    });
    expect(content.text).not.toContain("from null");
    expect(content.subject).toBe("Something's waiting for your review");
  });
});

describe("buildEmailContent: hours_stale", () => {
  it("includes the exact confirmUrl and needs no login", () => {
    const content = buildEmailContent({
      trigger: "hours_stale",
      memberId: "m1",
      confirmUrl: "https://iscbrewersguild.org/api/confirm-hours/abc123",
    });
    expect(content.text).toContain("https://iscbrewersguild.org/api/confirm-hours/abc123");
    expect(content.html).toContain("https://iscbrewersguild.org/api/confirm-hours/abc123");
    expect(content.text.toLowerCase()).toContain("no sign-in");
  });
});

describe("buildEmailContent: member_invited", () => {
  it("links to the Member Portal sign-in (SITE_URL/signin?next=/portal), not a token URL", () => {
    const content = buildEmailContent({ trigger: "member_invited", memberId: "m1", email: "new@example.com" });
    expect(content.text).toContain(`${SITE_URL}/signin?next=/portal`);
    expect(content.html).toContain(`${SITE_URL}/signin?next=/portal`);
  });

  it("links to the given site URL when one is passed (e.g. staging)", () => {
    const staging = "https://ie-brewers-guild-staging.boblelle77.workers.dev";
    const content = buildEmailContent({ trigger: "member_invited", memberId: "m1", email: "new@example.com" }, staging);
    expect(content.text).toContain(`${staging}/signin?next=/portal`);
    expect(content.html).toContain(`${staging}/signin?next=/portal`);
    expect(content.text).not.toContain(SITE_URL);
  });

  it("has one link, to sign in, and points to the guides on the sign-in page instead (owner, 2026-10-15)", () => {
    const content = buildEmailContent({ trigger: "member_invited", memberId: "m1", email: "new@example.com" });
    expect(content.html.match(/<a /g)).toHaveLength(1);
    expect(content.text).not.toContain("member-guide.pdf");
    expect(content.text).toContain("The sign-in page has links to our Member Guides");
  });

  it("points to the homepage's Member Portal link, as plain text (owner, 2026-11-02)", () => {
    const sentence =
      'You can always login to your account by going to the "Member Portal" link at the bottom-right of the homepage: iscbrewersguild.org';
    const content = buildEmailContent({ trigger: "member_invited", memberId: "m1", email: "new@example.com" });
    expect(content.text).toContain(sentence);
    expect(content.html).toContain("&quot;Member Portal&quot; link at the bottom-right of the homepage: iscbrewersguild.org");
    expect(content.html).not.toContain(`href="${SITE_URL}"`);
  });

  it("names the staging homepage when sent from staging", () => {
    const staging = "https://ie-brewers-guild-staging.boblelle77.workers.dev";
    const content = buildEmailContent({ trigger: "member_invited", memberId: "m1", email: "new@example.com" }, staging);
    expect(content.text).toContain("bottom-right of the homepage: ie-brewers-guild-staging.boblelle77.workers.dev");
  });

  it("names iscbrewersguild.org from any live-site address (owner, 2026-11-02)", () => {
    for (const live of ["https://www.iscbrewersguild.org", "https://ie-brewers-guild.boblelle77.workers.dev"]) {
      const content = buildEmailContent({ trigger: "member_invited", memberId: "m1", email: "new@example.com" }, live);
      expect(content.text).toContain("bottom-right of the homepage: iscbrewersguild.org\n");
    }
  });

  it("names the business in the subject and opening (owner's wording, 2026-10-19)", () => {
    const content = buildEmailContent({
      trigger: "member_invited",
      memberId: "m1",
      email: "new@example.com",
      businessName: "Metabolic Brewing Co.",
    });
    expect(content.subject).toBe(`Metabolic Brewing Co. is invited to the ${ORG_SHORT_NAME} Member Directory`);
    expect(content.text).toContain(
      `The ${ORG_NAME} has reserved a slot for Metabolic Brewing Co. to add your business profile to our Member Directory.`,
    );
    expect(content.text).toContain("complete your profile.");
    expect(content.text).toContain(`Here's the sign-in link: ${SITE_URL}/signin?next=/portal`);
    expect(content.text.endsWith(`Cheers!\n\nThe ${ORG_NAME}`)).toBe(true);
  });

  it("with no business name, says Your business", () => {
    const content = buildEmailContent({ trigger: "member_invited", memberId: "m1", email: "new@example.com" });
    expect(content.subject).toBe(`Your business is invited to the ${ORG_SHORT_NAME} Member Directory`);
  });

  it("replies go to the webmaster, since the sending address has no inbox", () => {
    const content = buildEmailContent({ trigger: "member_invited", memberId: "m1", email: "new@example.com" });
    expect(content.replyTo).toBe(MEMBER_INVITE_REPLY_TO);
    expect(MEMBER_INVITE_REPLY_TO).toBe("webmaster@iscbrewersguild.org");
  });

  it("uses the Guild's current name, never the outdated IE Brewers Guild", () => {
    const content = buildEmailContent({ trigger: "member_invited", memberId: "m1", email: "new@example.com" });
    expect(content.text).toContain(ORG_NAME);
    expect(content.subject).toContain(ORG_SHORT_NAME);
    for (const part of [content.subject, content.text, content.html]) {
      expect(part).not.toContain("IE Brewers Guild");
    }
  });
});

describe("buildEmailContent: contact_confirmation", () => {
  it("contains the spec's exact required sentence", () => {
    const content = buildEmailContent({
      trigger: "contact_confirmation",
      inquiryId: "i1",
      name: "Jo",
      email: "jo@example.com",
      wantsMembershipInfo: false,
    });
    expect(content.text).toContain("Thank you for reaching out. We have received your submission.");
  });

  it("adds the membership follow-up line only when the checkbox was checked", () => {
    const withMembership = buildEmailContent({
      trigger: "contact_confirmation",
      inquiryId: "i1",
      name: "Jo",
      email: "jo@example.com",
      wantsMembershipInfo: true,
    });
    const withoutMembership = buildEmailContent({
      trigger: "contact_confirmation",
      inquiryId: "i1",
      name: "Jo",
      email: "jo@example.com",
      wantsMembershipInfo: false,
    });
    expect(withMembership.text.toLowerCase()).toContain("membership");
    expect(withoutMembership.text.toLowerCase()).not.toContain("membership");
  });
});

describe("buildEmailContent: Join application emails", () => {
  const site = "https://iscbrewersguild.org";

  it("membership_application tells the Guild who applied and links the roster", () => {
    const content = buildEmailContent(
      {
        trigger: "membership_application",
        memberId: "m1",
        businessName: "Hop House",
        memberType: "allied",
        city: "Riverside",
        email: "sam@example.com",
        existingLogin: false,
      },
      site,
    );
    expect(content.subject).toBe("[Membership Application] Hop House");
    expect(content.text).toContain("Business: Hop House");
    expect(content.text).toContain("Type: Affiliate Member");
    expect(content.text).toContain("City: Riverside");
    expect(content.text).toContain("Email: sam@example.com");
    expect(content.text).toContain(`Review it: ${site}/guild/roster`);
    expect(content.html).toContain(`href="${site}/guild/roster"`);
    expect(content.text).not.toContain("already has a login");
  });

  it("membership_application sends a reply straight to the applicant", () => {
    const base = {
      trigger: "membership_application" as const,
      memberId: "m1",
      businessName: "Hop House",
      memberType: "allied" as const,
      city: "Riverside",
      existingLogin: false,
    };
    expect(buildEmailContent({ ...base, email: "sam@example.com" }, site).replyTo).toBe("sam@example.com");
    expect(buildEmailContent({ ...base, email: "sam,x@example.com" }, site).replyTo).toBeUndefined();
  });

  it("membership_application notes an email that already has a login", () => {
    const content = buildEmailContent(
      {
        trigger: "membership_application",
        memberId: "m1",
        businessName: "Hop House",
        memberType: "producer",
        city: "Riverside",
        email: "sam@example.com",
        existingLogin: true,
      },
      site,
    );
    const line =
      "This email already has a login on the site. Check that it's really them, then use Invite on the roster to link it.";
    expect(content.text).toContain(line);
    expect(content.html).toContain("This email already has a login on the site. Check that it&#39;s really them");
  });

  it("membership_application HTML-escapes applicant-controlled fields", () => {
    const content = buildEmailContent({
      trigger: "membership_application",
      memberId: "m1",
      businessName: "<b>Bad</b>",
      memberType: "producer",
      city: "<i>x</i>",
      email: "a@example.com",
      existingLogin: false,
    });
    expect(content.html).not.toContain("<b>Bad</b>");
    expect(content.html).toContain("&lt;b&gt;Bad&lt;/b&gt;");
    expect(content.html).toContain("&lt;i&gt;x&lt;/i&gt;");
  });

  it("application_details_added names the business and links the roster", () => {
    const content = buildEmailContent(
      { trigger: "application_details_added", memberId: "m1", businessName: "Hop House" },
      site,
    );
    expect(content.subject).toBe("Hop House added details to their application");
    expect(content.text).toContain(`${site}/guild/roster`);
    expect(content.html).toContain(`href="${site}/guild/roster"`);
  });

  it("tap_card_offer_submitted tells the Guild what to review and links the Offers tab", () => {
    const content = buildEmailContent(
      {
        trigger: "tap_card_offer_submitted",
        memberId: "m1",
        businessName: "Sample Brewery",
        label: "Visit 2",
        reward: "Free soft pretzel",
        terms: "One per visit. Food only.",
        change: false,
      },
      site,
    );
    expect(content.subject).toBe("Scan Pass: Sample Brewery sent a loyalty offer for approval");
    expect(content.text).toContain("Visit 2: Free soft pretzel");
    expect(content.text).toContain("Terms: One per visit. Food only.");
    expect(content.text).toContain(`${site}/guild/scan-pass?tab=offers`);
    expect(content.html).toContain(`href="${site}/guild/scan-pass?tab=offers"`);
    const change = buildEmailContent(
      { trigger: "tap_card_offer_submitted", memberId: "m1", businessName: "Sample <b>", label: "Every 3 visits", reward: "$1 off", terms: "", change: true },
      site,
    );
    expect(change.subject).toBe("Scan Pass: Sample <b> sent a change to a loyalty offer for approval");
    expect(change.text).not.toContain("Terms:");
    expect(change.html).toContain("Sample &lt;b&gt;");
  });

  it("beer_trail_joined tells the Guild who joined and whether it's on the map yet", () => {
    const payload = { trigger: "beer_trail_joined" as const, memberId: "m1", businessName: "Sample <b>", city: "Riverside", published: true };
    const content = buildEmailContent(payload, site);
    expect(content.subject).toBe("Beer Trail: Sample <b> (Riverside) joined the trail");
    expect(content.text).toContain("It's on the Beer Trail map now.");
    expect(content.html).toContain("Sample &lt;b&gt;");
    expect(content.html).toContain(`href="${site}/guild/roster"`);
    expect(buildEmailContent({ ...payload, city: null, published: false }, site).text).toContain("isn't published yet");
  });

  it("join_draft_link thanks the applicant and asks them to register on Zeffy for $0 (no code), with no profile link", () => {
    const content = buildEmailContent(
      { trigger: "join_draft_link", email: "sam@example.com", businessName: "Hop House" },
      site,
    );
    expect(content.subject).toBe("We got your application — next, register on Zeffy (free)");
    expect(content.text).toContain("Thanks for applying to the ISC Brewers Guild, Hop House!");
    expect(content.text).toContain(
      `Next, register your membership on Zeffy. No dues until February 1, 2027: registering is $0 today. ${MEMBERSHIP_DUES_URL}`,
    );
    expect(content.text).not.toMatch(/FY26|100% off/);
    expect(content.text).toContain(
      "Your $200 yearly dues are due by February 1, 2027. We'll send you the payment link in mid-January.",
    );
    expect(content.text).not.toContain("refund");
    expect(content.text).toContain(`After you register, sign in at ${site}/signin with sam@example.com to finish your profile.`);
    expect(content.text).not.toContain("/auth/confirm");
    expect(content.html).toContain(`href="${MEMBERSHIP_DUES_URL}"`);
    expect(content.html).toContain(`href="${site}/signin"`);
  });

  it("join_draft_link escapes the business name in the HTML", () => {
    const content = buildEmailContent({ trigger: "join_draft_link", email: "sam@example.com", businessName: "<b>Hop</b>" }, site);
    expect(content.html).not.toContain("<b>Hop</b>");
  });

  it("tap_card_welcome links the holder's card page", () => {
    const content = buildEmailContent(
      { trigger: "tap_card_welcome", email: "pat@example.com", name: "Pat Tester", cardUrl: `${site}/card` },
      site,
    );
    expect(content.subject).toBe("Your Inland Scan Pass is ready");
    expect(content.text).toContain("Hi Pat,");
    expect(content.text).toContain(`${site}/card`);
    expect(content.text).toContain(`${site}/trail`);
    expect(content.html).toContain(`href="${site}/card"`);
  });

  it("tap_card_signin_link carries the code, the one-time link, and says they expire", () => {
    const content = buildEmailContent(
      { trigger: "tap_card_signin_link", email: "pat@example.com", link: "https://x.test/card/login/abc", code: "042137" },
      site,
    );
    expect(content.subject).toBe("Your Inland Scan Pass sign-in code: 042137");
    expect(content.text).toContain("Your sign-in code: 042137");
    expect(content.text).toContain("https://x.test/card/login/abc");
    expect(content.text).toContain("work once and expire in 60 minutes");
    expect(content.html).toContain("042137");
    expect(content.html).toContain('href="https://x.test/card/login/abc"');
  });

  it("application_approved links the live page and the sign-in page", () => {
    const content = buildEmailContent(
      {
        trigger: "application_approved",
        memberId: "m1",
        businessName: "Hop House",
        email: "sam@example.com",
        profileUrl: "https://iscbrewersguild.org/members/hop-house",
      },
      site,
    );
    expect(content.subject).toBe("Welcome to the Guild — your page is live");
    expect(content.text).toContain("https://iscbrewersguild.org/members/hop-house");
    expect(content.text).toContain(`Sign in any time at ${site}/signin with sam@example.com.`);
    expect(content.html).toContain('href="https://iscbrewersguild.org/members/hop-house"');
  });

  it("join_application_approved says the page isn't public yet and how to finish and publish it", () => {
    const content = buildEmailContent(
      { trigger: "join_application_approved", memberId: "m1", businessName: "Hop House", email: "sam@example.com" },
      site,
    );
    expect(content.subject).toBe("You're approved — finish and publish your Guild page");
    expect(content.text).toContain("approved Hop House");
    expect(content.text).toContain("approved Hop House. However, your page isn't public yet; it's still in Draft mode.");
    expect(content.text).toContain(`Sign in at ${site}/signin with sam@example.com`);
    expect(content.text).toContain(
      "then be sure to press the Publish button for it to go live to the public.",
    );
    expect(content.html).toContain(`href="${site}/signin"`);
  });

  it("join_application_approved escapes the business name in the HTML", () => {
    const content = buildEmailContent(
      { trigger: "join_application_approved", memberId: "m1", businessName: "<b>Hop</b>", email: "sam@example.com" },
      site,
    );
    expect(content.html).not.toContain("<b>Hop</b>");
    expect(content.html).toContain("&lt;b&gt;Hop&lt;/b&gt;");
  });

  it("application_approved tells the new member about the Terms and Privacy Policy", () => {
    const content = buildEmailContent(
      {
        trigger: "application_approved",
        memberId: "m1",
        businessName: "Hop House",
        email: "sam@example.com",
        profileUrl: "https://iscbrewersguild.org/members/hop-house",
      },
      site,
    );
    expect(content.text).toContain(
      `Your membership and profile are covered by our Terms of Use (${site}/terms) and Privacy Policy (${site}/privacy).`,
    );
    expect(content.html).toContain(`href="${site}/terms"`);
    expect(content.html).toContain(`href="${site}/privacy"`);
  });
});

describe("buildEmailContent: contact_form_submitted", () => {
  it("includes the full inquiry content", () => {
    const content = buildEmailContent({
      trigger: "contact_form_submitted",
      inquiryId: "i1",
      name: "Jo Rivera",
      email: "jo@example.com",
      phone: "555-0100",
      message: "Tell me more.",
      wantsMembershipInfo: false,
    });
    expect(content.text).toContain("Jo Rivera");
    expect(content.text).toContain("jo@example.com");
    expect(content.text).toContain("555-0100");
    expect(content.text).toContain("Tell me more.");
  });

  it("sends a reply straight to the person who wrote in", () => {
    const content = buildEmailContent({
      trigger: "contact_form_submitted",
      inquiryId: "i1",
      name: "Jo Rivera",
      email: "jo@example.com",
      phone: null,
      message: null,
      wantsMembershipInfo: true,
    });
    expect(content.replyTo).toBe("jo@example.com");
  });

  it("leaves Reply alone for an address that could be read as several", () => {
    for (const email of ["jo,x@example.com", "jo;x@example.com", "<jo>@example.com", '"jo"@example.com']) {
      const content = buildEmailContent({
        trigger: "contact_form_submitted",
        inquiryId: "i1",
        name: "Jo",
        email,
        phone: null,
        message: null,
        wantsMembershipInfo: false,
      });
      expect(content.replyTo).toBeUndefined();
    }
  });

  it("flags the subject and body when it is a membership lead", () => {
    const content = buildEmailContent({
      trigger: "contact_form_submitted",
      inquiryId: "i1",
      name: "Jo Rivera",
      email: "jo@example.com",
      phone: null,
      message: null,
      wantsMembershipInfo: true,
    });
    expect(content.subject).toContain("Membership Lead");
    expect(content.text).toContain("MEMBERSHIP LEAD");
  });

  it("does not flag a plain general question", () => {
    const content = buildEmailContent({
      trigger: "contact_form_submitted",
      inquiryId: "i1",
      name: "Jo Rivera",
      email: "jo@example.com",
      phone: null,
      message: null,
      wantsMembershipInfo: false,
    });
    expect(content.subject).not.toContain("Membership Lead");
    expect(content.text).not.toContain("MEMBERSHIP LEAD");
  });

  it("renders a placeholder for a missing phone or message rather than the literal word null", () => {
    const content = buildEmailContent({
      trigger: "contact_form_submitted",
      inquiryId: "i1",
      name: "Jo Rivera",
      email: "jo@example.com",
      phone: null,
      message: null,
      wantsMembershipInfo: false,
    });
    expect(content.text).not.toContain("null");
  });

  it("HTML-escapes a submitter-controlled field", () => {
    const content = buildEmailContent({
      trigger: "contact_form_submitted",
      inquiryId: "i1",
      name: "Jo <script>alert(1)</script>",
      email: "jo@example.com",
      phone: null,
      message: null,
      wantsMembershipInfo: false,
    });
    expect(content.html).not.toContain("<script>");
    expect(content.html).toContain("&lt;script&gt;");
  });
});

describe("buildEmailContent: type_change_requested", () => {
  const payload = {
    trigger: "type_change_requested" as const,
    memberId: "m1",
    memberName: "Hop House",
    currentType: "producer" as const,
    requestedType: "allied" as const,
    note: "We sell grain now <3",
    requestedByEmail: "owner@hophouse.com",
  };

  it("names the member, both types, who asked and their note", () => {
    const content = buildEmailContent(payload);
    expect(content.text).toContain(
      "Hop House asked to change their member type from Producer to Affiliate Member.",
    );
    expect(content.text).toContain("Requested by: owner@hophouse.com");
    expect(content.text).toContain("Their note: We sell grain now <3");
    expect(content.subject).toBe("Hop House asked to change their member type");
  });

  it("links to the roster on the site that sent it and escapes the note", () => {
    const content = buildEmailContent(payload, "https://staging.example");
    expect(content.html).toContain('href="https://staging.example/guild/roster"');
    expect(content.html).toContain("We sell grain now &lt;3");
  });

  it("says when there's no note", () => {
    const content = buildEmailContent({ ...payload, note: null, requestedByEmail: null });
    expect(content.text).toContain("Their note: (no note)");
    expect(content.text).not.toContain("Requested by");
  });
});

describe("buildEmailContent: editor_invited", () => {
  const payload = {
    trigger: "editor_invited" as const,
    memberId: "m1",
    memberName: "Hop House",
    email: "sam@example.com",
    role: "media_events" as const,
    inviterEmail: "owner@hophouse.com",
  };

  it("says who invited them, to which member, and what they can edit", () => {
    const content = buildEmailContent(payload);
    expect(content.text).toContain("owner@hophouse.com invited you to help with Hop House's profile");
    expect(content.text).toContain("photos and its events");
    expect(content.text).toContain("sam@example.com");
  });

  it("describes a full editor's access", () => {
    const content = buildEmailContent({ ...payload, role: "editor" });
    expect(content.text).toContain("edit everything on its profile");
  });

  it("describes a co-owner's access", () => {
    const content = buildEmailContent({ ...payload, role: "co_owner" });
    expect(content.text).toContain("co-owner");
    expect(content.text).toContain("including adding people and connecting calendars");
    expect(content.subject).toBe("You're invited to help with Hop House's profile");
  });

  it("links to the Member Portal sign-in on the site that sent it", () => {
    const content = buildEmailContent(payload, "https://staging.example");
    expect(content.text).toContain("https://staging.example/signin?next=/portal");
    expect(content.html).toContain('href="https://staging.example/signin?next=/portal"');
  });

  it("names the Guild when a Guild admin sent the invite", () => {
    const content = buildEmailContent({ ...payload, inviterEmail: null });
    expect(content.text).toContain("The Inland Southern California Brewers Guild invited you");
  });
});

describe("buildEmailContent: guild_admin_invited", () => {
  const payload = {
    trigger: "guild_admin_invited" as const,
    email: "new.admin@example.com",
    inviterEmail: "boblelle77+sa@gmail.com",
  };

  it("says who invited them and links to sign-in on the site that sent it", () => {
    const content = buildEmailContent(payload, "https://staging.example");
    expect(content.text).toContain("boblelle77+sa@gmail.com invited you to be a Guild admin");
    expect(content.text).toContain("new.admin@example.com");
    expect(content.html).toContain('href="https://staging.example/signin"');
  });
});

describe("buildEmailContent: support_message", () => {
  const base = {
    trigger: "support_message" as const,
    to: "support@example.com",
    kind: "bug" as const,
    firstName: "Sam",
    email: "sam@example.com",
    message: "The <Publish> button does nothing.",
    memberName: "Rolling Taps",
    memberType: "mobile" as const,
    accountEmail: "sam@example.com",
    senderRole: "member" as const,
    pagePath: "/portal/basics",
    userAgent: "Mozilla/5.0 (iPhone)",
  };

  it("names the kind and the profile in the subject", () => {
    expect(buildEmailContent(base).subject).toBe("Bug report: Rolling Taps (Mobile member)");
    expect(buildEmailContent({ ...base, kind: "feature" }).subject).toBe(
      "Feature request: Rolling Taps (Mobile member)",
    );
  });

  it("says Guild admin screens, or No profile yet, when there's no profile", () => {
    const guild = { ...base, memberName: null, memberType: null, senderRole: "guild_admin" as const };
    expect(buildEmailContent(guild).subject).toBe("Bug report: Guild admin screens");
    expect(buildEmailContent({ ...guild, senderRole: "member" }).subject).toBe("Bug report: No profile yet");
  });

  it("marks messages sent from the staging site", () => {
    const content = buildEmailContent(base, "https://ie-brewers-guild-staging.boblelle77.workers.dev");
    expect(content.subject).toBe("[Staging] Bug report: Rolling Taps (Mobile member)");
    expect(content.text).toContain("Page: https://ie-brewers-guild-staging.boblelle77.workers.dev/portal/basics");
  });

  it("replies go to the sender, and the message is escaped in the HTML", () => {
    const content = buildEmailContent(base);
    expect(content.replyTo).toBe("sam@example.com");
    expect(content.text).toContain("The <Publish> button does nothing.");
    expect(content.text).toContain("Device: Mozilla/5.0 (iPhone)");
    expect(content.text).not.toContain("Signed in as");
    expect(content.html).toContain("The &lt;Publish&gt; button does nothing.");
  });

  it("shows the signed-in account when it differs, and a Guild admin editing as the member", () => {
    const content = buildEmailContent({
      ...base,
      accountEmail: "admin@example.com",
      senderRole: "guild_admin_as_member",
    });
    expect(content.text).toContain("Signed in as: admin@example.com");
    expect(content.text).toContain("Who: Guild admin, editing as this member");
  });
});

describe("buildEmailContent: business_invited (spec 2026-10-15)", () => {
  const payload = {
    trigger: "business_invited" as const,
    businessId: "b1",
    businessName: "Hangar 24 Brewing Co.",
    locationCount: 4,
    email: "boss@hangar24.example",
  };

  it("names the business in the subject and opening (owner's wording, 2026-10-19)", () => {
    const content = buildEmailContent(payload);
    expect(content.subject).toBe(`Hangar 24 Brewing Co. is invited to the ${ORG_SHORT_NAME} Member Directory`);
    expect(content.text).toContain(
      `The ${ORG_NAME} has reserved slots for Hangar 24 Brewing Co. to add your business profiles to our Member Directory.`,
    );
    expect(content.text).toContain("We look forward to seeing your profiles live on the website.");
  });

  it("has one link, to sign in to the Member Portal, and replies go to the webmaster", () => {
    const content = buildEmailContent(payload);
    expect(content.html.match(/<a /g)).toHaveLength(1);
    expect(content.text).toContain(`${SITE_URL}/signin?next=/portal`);
    expect(content.replyTo).toBe(MEMBER_INVITE_REPLY_TO);
  });

  it("points to the homepage's Member Portal link too", () => {
    const content = buildEmailContent(payload);
    expect(content.text).toContain(
      'You can always login to your account by going to the "Member Portal" link at the bottom-right of the homepage: iscbrewersguild.org',
    );
  });

  it("says the look is shared by all locations, then invites replies", () => {
    const content = buildEmailContent(payload);
    const sentence =
      "You'll set up the logo, cover photo and theme colors that will be shared by all locations, and then each location's own details.";
    expect(content.text).toContain(`${sentence}\n\nIf you have any questions or get stuck, just reply to this email`);
    expect(content.html).toContain("shared by all locations");
  });

  it("escapes the business name in the HTML", () => {
    const content = buildEmailContent({ ...payload, businessName: "<b>Bad</b> & Co." });
    expect(content.html).toContain("&lt;b&gt;Bad&lt;/b&gt; &amp; Co.");
  });
});

describe("buildEmailContent: business_location_added (spec 2026-10-15)", () => {
  const payload = {
    trigger: "business_location_added" as const,
    memberId: "m9",
    businessName: "Hangar 24 Brewing Co.",
    city: "Temecula",
    email: "boss@hangar24.example",
  };

  it("says which location was added and links to sign in", () => {
    const content = buildEmailContent(payload);
    expect(content.subject).toBe("A new location was added to Hangar 24 Brewing Co.");
    expect(content.text).toContain("A new location, Hangar 24 Brewing Co. · Temecula, was added to your business.");
    expect(content.text).toContain(`${SITE_URL}/signin?next=/portal`);
    expect(content.html.match(/<a /g)).toHaveLength(1);
    expect(content.replyTo).toBe(MEMBER_INVITE_REPLY_TO);
  });
});

describe("buildEmailContent: location_handoff_invited (spec 2026-10-15)", () => {
  const payload = {
    trigger: "location_handoff_invited" as const,
    memberId: "m2",
    businessName: "Hangar 24 Brewing Co.",
    city: "Riverside",
    email: "loc@hangar24.example",
    managerLabel: "boss@hangar24.example",
  };

  it("names the manager, the business and the city; one sign-in link; 14 days", () => {
    const content = buildEmailContent(payload);
    expect(content.subject).toBe("You're invited to manage Hangar 24 Brewing Co. · Riverside");
    expect(content.text).toContain(
      `boss@hangar24.example asked you to manage Hangar 24 Brewing Co. · Riverside on the ${ORG_SHORT_NAME} member directory.`,
    );
    expect(content.text).toContain("The invitation lasts 14 days.");
    expect(content.text).toContain(`${SITE_URL}/signin?next=/portal`);
    expect(content.html.match(/<a /g)).toHaveLength(1);
    expect(content.replyTo).toBe(MEMBER_INVITE_REPLY_TO);
  });

  it("escapes the names in the HTML", () => {
    const content = buildEmailContent({ ...payload, businessName: "<b>Bad</b>" });
    expect(content.html).toContain("&lt;b&gt;Bad&lt;/b&gt;");
  });
});
