import { describe, expect, it, vi } from "vitest";
import { parseScheduledFor, runScheduledBroadcasts } from "./broadcast-schedule";
import type { BroadcastJobRow, BroadcastMailer, BroadcastStore } from "./broadcast-core";
import type { AudienceMember, AudienceUserRow } from "./broadcast-audience";

const NOW = new Date("2026-12-10T16:00:00Z");

describe("parseScheduledFor", () => {
  it("empty means send now", () => {
    expect(parseScheduledFor(null, NOW)).toBeNull();
    expect(parseScheduledFor("", NOW)).toBeNull();
    expect(parseScheduledFor(undefined, NOW)).toBeNull();
  });
  it("must be at least a few minutes ahead", () => {
    expect(() => parseScheduledFor("2026-12-10T15:00:00Z", NOW)).toThrow("Pick a time at least a few minutes from now.");
    expect(() => parseScheduledFor("2026-12-10T16:01:00Z", NOW)).toThrow("Pick a time at least a few minutes from now.");
  });
  it("must be within 60 days", () => {
    expect(() => parseScheduledFor("2027-02-09T16:00:00Z", NOW)).toThrow("Pick a time within the next 60 days.");
  });
  it("accepts a time in range, as ISO", () => {
    expect(parseScheduledFor("2026-12-11T16:00:00.000Z", NOW)).toBe("2026-12-11T16:00:00.000Z");
  });
  it("refuses something that isn't a time", () => {
    expect(() => parseScheduledFor("soon", NOW)).toThrow("Pick a time at least a few minutes from now.");
  });
});

const M_PUB = "11111111-1111-4111-8111-111111111111";
const M_DRAFT = "22222222-2222-4222-8222-222222222222";

function scheduledRow(over: Partial<BroadcastJobRow> = {}): BroadcastJobRow {
  return {
    id: "b1",
    created_at: "2026-12-09T00:00:00Z",
    updated_at: "2026-12-09T00:00:00Z",
    total_recipients: 0,
    subject: "Finish your profile",
    body_html: "<p>Two minutes</p>",
    attachments: [],
    audience_type: "draft",
    audience_filter: null,
    member_ids: null,
    recipient_count: 0,
    failed_emails: [],
    status: "scheduled",
    pending_recipients: [],
    next_index: 0,
    sent_by_user_id: "u-super",
    site: "staging",
    send_as: "both",
    push_title: "ISC Brewers Guild",
    push_body: "Two minutes",
    sent_by_cron: true,
    scheduled_for: "2026-12-10T15:45:00Z",
    ...over,
  };
}

function cronStore(rows: BroadcastJobRow[], members: AudienceMember[], userRows: AudienceUserRow[]) {
  const state = { rows: rows.map((r) => structuredClone(r)), audits: [] as unknown[], claimSites: [] as string[] };
  const store = {
    claimScheduled: vi.fn(async (site: string, nowIso: string) => {
      state.claimSites.push(site);
      const due = state.rows.filter((r) => r.status === "scheduled" && r.site === site && (r.scheduled_for ?? "") <= nowIso);
      for (const r of due) r.status = "sending";
      return structuredClone(due);
    }),
    cronSending: vi.fn(async (site: string) =>
      structuredClone(state.rows.filter((r: BroadcastJobRow) => r.status === "sending" && r.sent_by_cron && r.site === site)),
    ),
    unclaimScheduled: vi.fn(async (id: string) => {
      const r = state.rows.find((x) => x.id === id);
      if (r && r.status === "sending" && !Array.isArray(r.audience_member_ids)) r.status = "scheduled";
    }),
    setResolved: vi.fn(async (id: string, patch: Partial<BroadcastJobRow>) => {
      Object.assign(state.rows.find((r) => r.id === id)!, structuredClone(patch));
    }),
    setPushCounts: vi.fn(async (id: string, sent: number, failed: number) => {
      Object.assign(state.rows.find((r) => r.id === id)!, { push_sent: sent, push_failed: failed });
    }),
    getBroadcast: vi.fn(async (id: string) => structuredClone(state.rows.find((r) => r.id === id) ?? null)),
    advanceBroadcast: vi.fn(async (id: string, from: number, patch: Partial<BroadcastJobRow>) => {
      const r = state.rows.find((x) => x.id === id);
      if (!r || r.status !== "sending" || r.next_index !== from) return false;
      Object.assign(r, structuredClone(patch));
      return true;
    }),
    listMembers: vi.fn(async () => members),
    listCategories: vi.fn(async () => []),
    listMemberUsers: vi.fn(async (ids: string[]) => userRows.filter((r) => ids.includes(r.member_id))),
    emailsFor: vi.fn(async (ids: string[]) => new Map(ids.map((id) => [id, `${id}@example.com`]))),
    unsubscribedUserIds: vi.fn(async () => new Set<string>()),
    unsubscribedAmong: vi.fn(async () => new Set<string>()),
    signAttachmentUrl: vi.fn(async (p: string) => p),
    audit: vi.fn(async (e: unknown) => {
      state.audits.push(e);
    }),
    clearDraftIfSavedBy: vi.fn(async () => {}),
  } as unknown as BroadcastStore;
  return { store, state };
}

function mailer() {
  const sent: string[] = [];
  const m: BroadcastMailer = {
    siteUrl: "https://ie-brewers-guild-staging.boblelle77.workers.dev",
    unsubscribeSecret: "s",
    sendEmails: vi.fn(async (p: Parameters<BroadcastMailer["sendEmails"]>[0]) => {
      const emails = p.recipients.map((r) => r.email);
      sent.push(...emails);
      return { sent: emails, failed: [] };
    }),
  };
  return { mailer: m, sent };
}

function pushDeps(devices: string[]) {
  const delivered: string[] = [];
  const pushStore = {
    subscriptionsFor: vi.fn(async (ids: string[]) =>
      devices.filter((u) => ids.includes(u)).map((u) => ({ id: `d-${u}`, userId: u, endpoint: "e", p256dh: "k", auth: "a" })),
    ),
    deleteSubscriptions: vi.fn(async () => {}),
    touchSubscriptions: vi.fn(async () => {}),
  };
  const deliver = vi.fn(async (s: { userId: string }) => {
    delivered.push(s.userId);
    return { status: 201 };
  });
  return { pushStore, deliver, delivered };
}

const MEMBERS: AudienceMember[] = [
  { id: M_PUB, business_name: "Pub", member_type: "producer", status: "published", categoryIds: [] },
  { id: M_DRAFT, business_name: "Draft", member_type: "producer", status: "draft", categoryIds: [] },
];
const USERS: AudienceUserRow[] = [
  { member_id: M_PUB, user_id: "p1", role: "owner", created_at: "2026-01-01" },
  { member_id: M_DRAFT, user_id: "d1", role: "owner", created_at: "2026-01-01" },
  { member_id: M_DRAFT, user_id: "d2", role: "editor", created_at: "2026-01-01" },
];

describe("runScheduledBroadcasts", () => {
  it("sends a due Draft nudge: push to the draft team, email to its owner, then marks it sent", async () => {
    const { store, state } = cronStore([scheduledRow()], MEMBERS, USERS);
    const m = mailer();
    const p = pushDeps(["d2", "p1"]);
    await runScheduledBroadcasts({ store, mailer: m.mailer, deliver: p.deliver, pushStore: p.pushStore, site: "staging", now: NOW, maxBatches: 20 });
    expect(p.delivered).toEqual(["d2"]);
    expect(m.sent).toEqual(["d1@example.com"]);
    expect(state.rows[0]).toMatchObject({ status: "sent", push_sent: 1, audience_member_ids: [M_DRAFT] });
  });

  it("scheduled emails ask members to reply to webmaster@, not the admin who scheduled them", async () => {
    const { store } = cronStore([scheduledRow()], MEMBERS, USERS);
    const m = mailer();
    const p = pushDeps([]);
    await runScheduledBroadcasts({ store, mailer: m.mailer, deliver: p.deliver, pushStore: p.pushStore, site: "staging", now: NOW, maxBatches: 20 });
    const calls = (m.mailer.sendEmails as unknown as { mock: { calls: [{ replyTo: string }][] } }).mock.calls;
    expect(calls.length).toBeGreaterThan(0);
    for (const [arg] of calls) expect(arg.replyTo).toBe("webmaster@iscbrewersguild.org");
  });

  it("a member who published after scheduling drops out", async () => {
    const published = MEMBERS.map((x) => ({ ...x, status: "published" }));
    const { store, state } = cronStore([scheduledRow()], published, USERS);
    const m = mailer();
    const p = pushDeps(["d1", "d2"]);
    await runScheduledBroadcasts({ store, mailer: m.mailer, deliver: p.deliver, pushStore: p.pushStore, site: "staging", now: NOW, maxBatches: 20 });
    expect(p.delivered).toEqual([]);
    expect(m.sent).toEqual([]);
    expect(state.rows[0].audience_member_ids).toEqual([]);
  });

  it("two runs at once send exactly once", async () => {
    const { store } = cronStore([scheduledRow()], MEMBERS, USERS);
    const m = mailer();
    const p = pushDeps(["d2"]);
    const deps = { store, mailer: m.mailer, deliver: p.deliver, pushStore: p.pushStore, site: "staging" as const, now: NOW, maxBatches: 20 };
    await Promise.all([runScheduledBroadcasts(deps), runScheduledBroadcasts(deps)]);
    expect(p.delivered).toEqual(["d2"]);
    expect(m.sent).toEqual(["d1@example.com"]);
  });

  it("the live cron never claims a staging row", async () => {
    const { store, state } = cronStore([scheduledRow()], MEMBERS, USERS);
    const p = pushDeps(["d2"]);
    await runScheduledBroadcasts({ store, mailer: mailer().mailer, deliver: p.deliver, pushStore: p.pushStore, site: "live", now: NOW, maxBatches: 20 });
    expect(state.claimSites).toEqual(["live"]);
    expect(state.rows[0].status).toBe("scheduled");
    expect(p.delivered).toEqual([]);
  });

  it("an unknown site does nothing at all", async () => {
    const { store } = cronStore([scheduledRow()], MEMBERS, USERS);
    await runScheduledBroadcasts({ store, mailer: null, deliver: null, pushStore: pushDeps([]).pushStore, site: null, now: NOW, maxBatches: 20 });
    expect(store.claimScheduled).not.toHaveBeenCalled();
  });

  it("a hiccup before the audience is known puts it back, and the next run sends it", async () => {
    const { store, state } = cronStore([scheduledRow()], MEMBERS, USERS);
    vi.mocked(store.listMemberUsers).mockImplementationOnce(async () => {
      throw new Error("network blip");
    });
    const m = mailer();
    const p = pushDeps(["d2"]);
    const deps = { store, mailer: m.mailer, deliver: p.deliver, pushStore: p.pushStore, site: "staging" as const, now: NOW, maxBatches: 20 };
    await runScheduledBroadcasts(deps);
    expect(state.rows[0].status).toBe("scheduled");
    expect(p.delivered).toEqual([]);
    await runScheduledBroadcasts(deps);
    expect(p.delivered).toEqual(["d2"]);
    expect(m.sent).toEqual(["d1@example.com"]);
    expect(state.rows[0].status).toBe("sent");
  });

  it("a scheduled push-only send records that it went out in the Audit log", async () => {
    const { store, state } = cronStore([scheduledRow({ send_as: "push" })], MEMBERS, USERS);
    const p = pushDeps(["d1"]);
    await runScheduledBroadcasts({ store, mailer: null, deliver: p.deliver, pushStore: p.pushStore, site: "staging", now: NOW, maxBatches: 20 });
    expect(state.rows[0].status).toBe("sent");
    expect(state.audits).toEqual([
      expect.objectContaining({
        action: "update",
        rowId: "b1",
        actorUserId: "u-super",
        details: expect.objectContaining({ send_as: "push", push_sent: 1, recipient_count: 0 }),
      }),
    ]);
  });

  it("not due yet: nothing sent", async () => {
    const { store, state } = cronStore([scheduledRow({ scheduled_for: "2026-12-10T17:00:00Z" })], MEMBERS, USERS);
    await runScheduledBroadcasts({ store, mailer: mailer().mailer, deliver: null, pushStore: pushDeps([]).pushStore, site: "staging", now: NOW, maxBatches: 20 });
    expect(state.rows[0].status).toBe("scheduled");
  });
});
