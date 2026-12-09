import { describe, expect, it, vi } from "vitest";
import { loadReachabilityCore } from "./broadcast-reach";
import type { BroadcastGate, BroadcastStore } from "./broadcast-core";

const A = "11111111-1111-4111-8111-111111111111";
const B = "22222222-2222-4222-8222-222222222222";
const GONE = "33333333-3333-4333-8333-333333333333";

function gate(opts: { superAdmin?: boolean } = {}) {
  const store = {
    listMembers: vi.fn(async () => [
      { id: A, business_name: "Alpha Brewing", member_type: "producer", status: "published", categoryIds: [] },
      { id: B, business_name: "Beta Tacos", member_type: "mobile", status: "draft", categoryIds: [] },
      { id: GONE, business_name: "Gone", member_type: "producer", status: "suspended", categoryIds: [] },
    ]),
    listMemberUsers: vi.fn(async (ids: string[]) =>
      [
        { member_id: A, user_id: "ed", role: "editor", created_at: "2026-01-03" },
        { member_id: A, user_id: "own", role: "owner", created_at: "2026-01-01" },
        { member_id: A, user_id: "co", role: "co_owner", created_at: "2026-01-02" },
        { member_id: B, user_id: "own", role: "owner", created_at: "2026-01-01" },
        { member_id: B, user_id: "media", role: "media_events", created_at: "2026-01-01" },
        { member_id: GONE, user_id: "x", role: "owner", created_at: "2026-01-01" },
      ].filter((r) => ids.includes(r.member_id)),
    ),
    emailsFor: vi.fn(async (ids: string[]) => new Map(ids.map((id) => [id, `${id}@example.com`]))),
    unsubscribedUserIds: vi.fn(async () => new Set(["co", "x"])),
    unsubscribeDates: vi.fn(async () => new Map([["co", "2026-12-03T18:00:00Z"], ["x", "2026-12-01T00:00:00Z"]])),
    pushDeviceCounts: vi.fn(async (_site: string) => new Map([["ed", 2], ["media", 1]])),
  } as unknown as BroadcastStore;
  const g: BroadcastGate = {
    requireSuperAdmin: async (action) => {
      if (opts.superAdmin === false) throw new Error(`Only the super admin can ${action}.`);
      return { userId: "u-super", email: "boss@example.com" };
    },
    openStore: vi.fn(async () => store),
  };
  return { g, store };
}

describe("loadReachabilityCore", () => {
  it("totals over active members only", async () => {
    const { g } = gate();
    const r = await loadReachabilityCore(g, "live");
    // Email: own (once, on two teams); co unsubscribed. Unsubscribed on active teams: co.
    expect(r.totals).toEqual({ emailPeople: 1, unsubscribed: 1, pushPeople: 2, pushMembers: 2 });
  });
  it("lists each business's people, owners first, with unsubscribe dates and devices", async () => {
    const { g } = gate();
    const r = await loadReachabilityCore(g, "live");
    expect(r.members.map((m) => m.name)).toEqual(["Alpha Brewing", "Beta Tacos"]);
    expect(r.members[0].people.map((p) => p.role)).toEqual(["owner", "co_owner", "editor"]);
    expect(r.members[0].people[1]).toMatchObject({ userId: "co", unsubscribedAt: "2026-12-03T18:00:00Z", pushDevices: 0 });
    expect(r.members[0].people[2]).toMatchObject({ userId: "ed", pushDevices: 2, email: "ed@example.com" });
  });
  it("no site: nobody counted for push", async () => {
    const { g, store } = gate();
    const r = await loadReachabilityCore(g, null);
    expect(r.totals.pushPeople).toBe(0);
    expect(store.pushDeviceCounts).not.toHaveBeenCalled();
  });
  it("super admin only, checked before the store", async () => {
    const { g } = gate({ superAdmin: false });
    await expect(loadReachabilityCore(g, "live")).rejects.toThrow("Only the super admin");
    expect(g.openStore).not.toHaveBeenCalled();
  });
});
