import { describe, expect, it, vi } from "vitest";
import {
  pushSiteFromOrigin,
  sendPushToUsers,
  type PushStore,
  type StoredPushSubscription,
} from "./push-core";
import { SITE_URL } from "@/lib/email/build-email-content";

const message = { title: "ISC Brewers Guild", body: "Meeting Thursday", url: "/portal/notifications" };

function sub(id: string, userId: string): StoredPushSubscription {
  return { id, userId, endpoint: `https://fcm.googleapis.com/fcm/send/${id}`, p256dh: "k", auth: "a" };
}

function fakeStore(subs: StoredPushSubscription[]) {
  const store = {
    subscriptionsFor: vi.fn(async (userIds: string[]) => subs.filter((s) => userIds.includes(s.userId))),
    deleteSubscriptions: vi.fn(async (_ids: string[]) => {}),
    touchSubscriptions: vi.fn(async (_ids: string[]) => {}),
  } satisfies PushStore;
  return store;
}

describe("sendPushToUsers", () => {
  it("a hiccup tidying up after the pushes went out is not reported as a failed send", async () => {
    const store = fakeStore([sub("d1", "u1"), sub("d2", "u2")]);
    store.deleteSubscriptions.mockRejectedValueOnce(new Error("db blip"));
    store.touchSubscriptions.mockRejectedValueOnce(new Error("db blip"));
    const deliver = vi.fn(async (s: StoredPushSubscription) => ({ status: s.id === "d1" ? 201 : 410 }));
    const result = await sendPushToUsers(store, deliver, "live", ["u1", "u2"], message);
    expect(result).toMatchObject({ sent: 1, removed: 1 });
  });

  it("sends to every device of every user once", async () => {
    const store = fakeStore([sub("d1", "u1"), sub("d2", "u1"), sub("d3", "u2")]);
    const deliver = vi.fn(async () => ({ status: 201 }));
    const result = await sendPushToUsers(store, deliver, "live", ["u1", "u1", "u2"], message);
    expect(deliver).toHaveBeenCalledTimes(3);
    expect(result).toEqual({ people: 2, devices: 3, sent: 3, failed: 0, removed: 0 });
  });

  it("dedupes users", async () => {
    const store = fakeStore([sub("d1", "u1")]);
    await sendPushToUsers(store, async () => ({ status: 201 }), "staging", ["u1", "u2", "u1", "u2"], message);
    expect(store.subscriptionsFor).toHaveBeenCalledWith(["u1", "u2"], "staging");
  });

  it("removes gone devices and keeps going", async () => {
    const store = fakeStore([sub("g410", "u1"), sub("g404", "u1"), sub("e500", "u2"), sub("thrown", "u2"), sub("ok", "u3")]);
    const deliver = vi.fn(async (s: StoredPushSubscription) => {
      if (s.id === "g410") return { status: 410 };
      if (s.id === "g404") return { status: 404 };
      if (s.id === "e500") return { status: 500 };
      if (s.id === "thrown") throw new Error("network");
      return { status: 201 };
    });
    const result = await sendPushToUsers(store, deliver, "live", ["u1", "u2", "u3"], message);
    expect(result).toEqual({ people: 3, devices: 5, sent: 1, failed: 4, removed: 2 });
    expect(store.deleteSubscriptions).toHaveBeenCalledWith(expect.arrayContaining(["g410", "g404"]));
    expect(store.deleteSubscriptions.mock.calls[0][0]).toHaveLength(2);
    expect(store.touchSubscriptions).toHaveBeenCalledWith(["ok"]);
  });

  it("no users → no store call", async () => {
    const store = fakeStore([]);
    const deliver = vi.fn(async () => ({ status: 201 }));
    const result = await sendPushToUsers(store, deliver, "live", [], message);
    expect(store.subscriptionsFor).not.toHaveBeenCalled();
    expect(deliver).not.toHaveBeenCalled();
    expect(result).toEqual({ people: 0, devices: 0, sent: 0, failed: 0, removed: 0 });
  });

  it("never sends more than 10 at a time", async () => {
    const subs = Array.from({ length: 25 }, (_, i) => sub(`d${i}`, `u${i}`));
    const store = fakeStore(subs);
    let inFlight = 0;
    let most = 0;
    const deliver = async () => {
      inFlight++;
      most = Math.max(most, inFlight);
      await new Promise((r) => setTimeout(r, 1));
      inFlight--;
      return { status: 201 };
    };
    const result = await sendPushToUsers(store, deliver, "live", subs.map((s) => s.userId), message);
    expect(result.sent).toBe(25);
    expect(most).toBeLessThanOrEqual(10);
  });
});

describe("pushSiteFromOrigin", () => {
  it("live origin → live", () => expect(pushSiteFromOrigin(SITE_URL)).toBe("live"));
  it("staging origin → staging", () =>
    expect(pushSiteFromOrigin("https://ie-brewers-guild-staging.boblelle77.workers.dev")).toBe("staging"));
  it("missing or other → null", () => {
    expect(pushSiteFromOrigin(undefined)).toBeNull();
    expect(pushSiteFromOrigin("https://example.com")).toBeNull();
  });
});
