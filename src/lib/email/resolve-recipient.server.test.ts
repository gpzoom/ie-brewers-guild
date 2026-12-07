import { describe, expect, it } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import { resolveRecipient } from "./resolve-recipient.server";
import { GUILD_NOTIFICATION_EMAIL, STAGING_GUILD_NOTIFICATION_EMAIL } from "./build-email-content";

function fakeSupabase(opts: {
  memberUser: { user_id: string } | null;
  userEmail: string | null;
  /** Ordered by created_at ascending; overrides memberUser. */
  rows?: Array<{ user_id: string; role: string }>;
  emailsByUser?: Record<string, string>;
}): SupabaseClient {
  return {
    from(table: string) {
      if (table === "member_users") {
        return {
          select: () => ({
            eq: () => ({
              order: async () => ({
                data: opts.rows ?? (opts.memberUser ? [{ ...opts.memberUser, role: "owner" }] : []),
                error: null,
              }),
            }),
          }),
        };
      }
      throw new Error(`unexpected table ${table}`);
    },
    auth: {
      admin: {
        getUserById: async (id: string) => ({
          data: opts.emailsByUser
            ? { user: { email: opts.emailsByUser[id] } }
            : opts.userEmail
              ? { user: { email: opts.userEmail } }
              : { user: null },
          error: null,
        }),
      },
    },
  } as unknown as SupabaseClient;
}

describe("resolveRecipient", () => {
  it("member_invited uses the payload's own email, with no DB lookup", async () => {
    const supabase = fakeSupabase({ memberUser: null, userEmail: null });
    const to = await resolveRecipient({ trigger: "member_invited", memberId: "m1", email: "new@example.com" }, supabase);
    expect(to).toEqual(["new@example.com"]);
  });

  it("contact_confirmation uses the payload's own email", async () => {
    const supabase = fakeSupabase({ memberUser: null, userEmail: null });
    const to = await resolveRecipient(
      { trigger: "contact_confirmation", inquiryId: "i1", name: "Jo", email: "jo@example.com", wantsMembershipInfo: false },
      supabase,
    );
    expect(to).toEqual(["jo@example.com"]);
  });

  it("contact_form_submitted always goes to the Guild's notification address", async () => {
    const supabase = fakeSupabase({ memberUser: null, userEmail: null });
    const to = await resolveRecipient(
      {
        trigger: "contact_form_submitted",
        inquiryId: "i1",
        name: "Jo",
        email: "jo@example.com",
        phone: null,
        message: null,
        wantsMembershipInfo: false,
      },
      supabase,
    );
    expect(to).toEqual([GUILD_NOTIFICATION_EMAIL]);
  });

  it("type_change_requested always goes to the Guild's notification address", async () => {
    const supabase = fakeSupabase({ memberUser: { user_id: "u1" }, userEmail: "owner@example.com" });
    const to = await resolveRecipient(
      { trigger: "type_change_requested", memberId: "m1", memberName: "Hop House", currentType: "producer", requestedType: "allied", note: null, requestedByEmail: null },
      supabase,
    );
    expect(to).toEqual([GUILD_NOTIFICATION_EMAIL]);
  });

  it("Guild-bound emails sent from the staging site go to the staging test inbox", async () => {
    const supabase = fakeSupabase({ memberUser: { user_id: "u1" }, userEmail: "owner@example.com" });
    const to = await resolveRecipient(
      { trigger: "type_change_requested", memberId: "m1", memberName: "Hop House", currentType: "producer", requestedType: "allied", note: null, requestedByEmail: null },
      supabase,
      "https://ie-brewers-guild-staging.boblelle77.workers.dev",
    );
    expect(to).toEqual([STAGING_GUILD_NOTIFICATION_EMAIL]);
  });

  it("Guild-bound emails from production (or anywhere else) go to the real Guild inbox", async () => {
    const supabase = fakeSupabase({ memberUser: { user_id: "u1" }, userEmail: "owner@example.com" });
    for (const siteUrl of ["https://iscbrewersguild.org", "https://ie-brewers-guild.boblelle77.workers.dev", null]) {
      const to = await resolveRecipient(
        {
          trigger: "contact_form_submitted",
          inquiryId: "i1",
          name: "Jo",
          email: "jo@example.com",
          phone: null,
          message: null,
          wantsMembershipInfo: false,
        },
        supabase,
        siteUrl,
      );
      expect(to).toEqual([GUILD_NOTIFICATION_EMAIL]);
    }
  });

  it("creator_upload_pending resolves the first member_users owner's real email", async () => {
    const supabase = fakeSupabase({ memberUser: { user_id: "u1" }, userEmail: "owner@example.com" });
    const to = await resolveRecipient(
      { trigger: "creator_upload_pending", memberId: "m1", assetId: "a1", creatorName: null },
      supabase,
    );
    expect(to).toEqual(["owner@example.com"]);
  });

  it("hours_stale resolves the first member_users owner's real email", async () => {
    const supabase = fakeSupabase({ memberUser: { user_id: "u1" }, userEmail: "owner@example.com" });
    const to = await resolveRecipient(
      { trigger: "hours_stale", memberId: "m1", confirmUrl: "https://x/y" },
      supabase,
    );
    expect(to).toEqual(["owner@example.com"]);
  });

  it("emails the owner, not an older editor link (a handed-off location's business manager)", async () => {
    const supabase = fakeSupabase({
      memberUser: null,
      userEmail: null,
      rows: [
        { user_id: "manager", role: "editor" },
        { user_id: "owner", role: "owner" },
      ],
      emailsByUser: { manager: "manager@example.com", owner: "owner@example.com" },
    });
    const to = await resolveRecipient({ trigger: "hours_stale", memberId: "m1", confirmUrl: "https://x/y" }, supabase);
    expect(to).toEqual(["owner@example.com"]);
  });

  it("with no owner row, falls back to the earliest member_users row", async () => {
    const supabase = fakeSupabase({
      memberUser: null,
      userEmail: null,
      rows: [
        { user_id: "first", role: "editor" },
        { user_id: "second", role: "editor" },
      ],
      emailsByUser: { first: "first@example.com", second: "second@example.com" },
    });
    const to = await resolveRecipient({ trigger: "hours_stale", memberId: "m1", confirmUrl: "https://x/y" }, supabase);
    expect(to).toEqual(["first@example.com"]);
  });

  it("returns null when the member has no member_users row yet (unclaimed, imported member)", async () => {
    const supabase = fakeSupabase({ memberUser: null, userEmail: null });
    const to = await resolveRecipient(
      { trigger: "hours_stale", memberId: "m1", confirmUrl: "https://x/y" },
      supabase,
    );
    expect(to).toEqual([]);
  });

  it("returns null when the member_users row's user can't be looked up", async () => {
    const supabase = fakeSupabase({ memberUser: { user_id: "u1" }, userEmail: null });
    const to = await resolveRecipient(
      { trigger: "creator_upload_pending", memberId: "m1", assetId: "a1", creatorName: null },
      supabase,
    );
    expect(to).toEqual([]);
  });
});

describe("resolveRecipient: portal emails", () => {
  it("type_change_requested goes to the Guild", async () => {
    const supabase = fakeSupabase({ memberUser: { user_id: "u1" }, userEmail: "owner@example.com" });
    const to = await resolveRecipient(
      {
        trigger: "type_change_requested",
        memberId: "m1",
        memberName: "Hop House",
        currentType: "producer",
        requestedType: "allied",
        note: null,
        requestedByEmail: "owner@example.com",
      },
      supabase,
    );
    expect(to).toEqual([GUILD_NOTIFICATION_EMAIL]);
  });

  it("editor_invited goes to the invitee", async () => {
    const supabase = fakeSupabase({ memberUser: { user_id: "u1" }, userEmail: "owner@example.com" });
    const to = await resolveRecipient(
      {
        trigger: "editor_invited",
        memberId: "m1",
        memberName: "Hop House",
        email: "sam@example.com",
        role: "editor",
        inviterEmail: "owner@example.com",
      },
      supabase,
    );
    expect(to).toEqual(["sam@example.com"]);
  });
});

describe("resolveRecipient: Join application emails", () => {
  it("application emails to the Guild go to the Guild inbox", async () => {
    const supabase = fakeSupabase({ memberUser: null, userEmail: null });
    await expect(
      resolveRecipient(
        { trigger: "membership_application", memberId: "m", businessName: "B", memberType: "producer", city: "C", email: "a@x.com", existingLogin: false },
        supabase,
      ),
    ).resolves.toEqual([GUILD_NOTIFICATION_EMAIL]);
    await expect(
      resolveRecipient({ trigger: "application_details_added", memberId: "m", businessName: "B" }, supabase),
    ).resolves.toEqual([GUILD_NOTIFICATION_EMAIL]);
    await expect(
      resolveRecipient(
        { trigger: "application_details_added", memberId: "m", businessName: "B" },
        supabase,
        "https://ie-brewers-guild-staging.boblelle77.workers.dev",
      ),
    ).resolves.toEqual([STAGING_GUILD_NOTIFICATION_EMAIL]);
  });

  it("a submitted Scan Pass offer goes to the Guild inbox (the test inbox from staging)", async () => {
    const supabase = fakeSupabase({ memberUser: null, userEmail: null });
    const payload = { trigger: "tap_card_offer_submitted" as const, memberId: "m", businessName: "B", label: "Visit 2", reward: "R", terms: "", change: false };
    await expect(resolveRecipient(payload, supabase)).resolves.toEqual([GUILD_NOTIFICATION_EMAIL]);
    await expect(
      resolveRecipient(payload, supabase, "https://ie-brewers-guild-staging.boblelle77.workers.dev"),
    ).resolves.toEqual([STAGING_GUILD_NOTIFICATION_EMAIL]);
  });

  it("a Beer Trail opt-in goes to the Guild inbox", async () => {
    const supabase = fakeSupabase({ memberUser: null, userEmail: null });
    const payload = { trigger: "beer_trail_joined" as const, memberId: "m", businessName: "B", city: null, published: true };
    await expect(resolveRecipient(payload, supabase)).resolves.toEqual([GUILD_NOTIFICATION_EMAIL]);
  });

  it("the draft link and approval go to the applicant's own address", async () => {
    const supabase = fakeSupabase({ memberUser: null, userEmail: null });
    await expect(
      resolveRecipient({ trigger: "join_draft_link", email: "a@x.com", businessName: "B", link: "https://x/y" }, supabase),
    ).resolves.toEqual(["a@x.com"]);
    await expect(
      resolveRecipient(
        { trigger: "application_approved", memberId: "m", businessName: "B", email: "a@x.com", profileUrl: "https://x/p" },
        supabase,
      ),
    ).resolves.toEqual(["a@x.com"]);
    await expect(
      resolveRecipient({ trigger: "join_application_approved", memberId: "m", businessName: "B", email: "a@x.com" }, supabase),
    ).resolves.toEqual(["a@x.com"]);
  });
});

describe("resolveRecipient: Help button", () => {
  it("support_message goes to the inbox the server chose", async () => {
    const supabase = fakeSupabase({ memberUser: null, userEmail: null });
    const to = await resolveRecipient(
      {
        trigger: "support_message",
        to: "support@example.com",
        kind: "bug",
        firstName: "Sam",
        email: "sam@example.com",
        message: "It broke.",
        memberName: null,
        memberType: null,
        accountEmail: null,
        senderRole: "guild_admin",
        pagePath: "/guild",
        userAgent: null,
      },
      supabase,
    );
    expect(to).toEqual(["support@example.com"]);
  });

  it("business emails go to the address in the payload", async () => {
    const supabase = fakeSupabase({ memberUser: null, userEmail: null });
    await expect(
      resolveRecipient({ trigger: "business_invited", businessId: "b", businessName: "B", locationCount: 2, email: "a@x.com" }, supabase),
    ).resolves.toEqual(["a@x.com"]);
    await expect(
      resolveRecipient({ trigger: "business_location_added", memberId: "m", businessName: "B", city: "C", email: "a@x.com" }, supabase),
    ).resolves.toEqual(["a@x.com"]);
    await expect(
      resolveRecipient(
        { trigger: "location_handoff_invited", memberId: "m", businessName: "B", city: "C", email: "a@x.com", managerLabel: "boss@x.com" },
        supabase,
      ),
    ).resolves.toEqual(["a@x.com"]);
  });
});

describe("resolveRecipient: owner and co-owners", () => {
  it("hours_stale goes to the owner and every co-owner, not the business manager", async () => {
    const supabase = fakeSupabase({
      memberUser: null,
      userEmail: null,
      rows: [
        { user_id: "manager", role: "editor" },
        { user_id: "owner", role: "owner" },
        { user_id: "co", role: "co_owner" },
      ],
      emailsByUser: { manager: "manager@example.com", owner: "owner@example.com", co: "co@example.com" },
    });
    const to = await resolveRecipient({ trigger: "hours_stale", memberId: "m1", confirmUrl: "https://x/y" }, supabase);
    expect(to).toEqual(["owner@example.com", "co@example.com"]);
  });

  it("drops a recipient whose user can't be looked up", async () => {
    const supabase = fakeSupabase({
      memberUser: null,
      userEmail: null,
      rows: [
        { user_id: "owner", role: "owner" },
        { user_id: "co", role: "co_owner" },
      ],
      emailsByUser: { owner: "owner@example.com" },
    });
    const to = await resolveRecipient(
      { trigger: "creator_upload_pending", memberId: "m1", assetId: "a1", creatorName: null },
      supabase,
    );
    expect(to).toEqual(["owner@example.com"]);
  });
});
