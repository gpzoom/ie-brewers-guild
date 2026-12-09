/**
 * Sending phone (web push) notifications to a list of people. Pure: the
 * subscription store and the delivery are passed in, so the Broadcast screen,
 * the cron and the tests share one implementation.
 *
 * Staging and live share one database but have their own push keys, so every
 * subscription belongs to a site and a send only reaches its own site's rows.
 */
import { siteRole } from "@/lib/events/guest-stop-send";

export type PushSite = "live" | "staging";
export type StoredPushSubscription = { id: string; userId: string; endpoint: string; p256dh: string; auth: string };
export type PushMessage = { title: string; body: string; url: string };

export interface PushStore {
  subscriptionsFor(userIds: string[], site: PushSite): Promise<StoredPushSubscription[]>;
  deleteSubscriptions(ids: string[]): Promise<void>;
  /** last_used_at = now() */
  touchSubscriptions(ids: string[]): Promise<void>;
}

export type PushDeliver = (sub: StoredPushSubscription, message: PushMessage) => Promise<{ status: number }>;
export type PushResult = { people: number; devices: number; sent: number; failed: number; removed: number };

/** The push tap opens the portal's Notifications. */
export const PUSH_TAP_URL = "/portal/notifications";

const CONCURRENCY = 10;

/**
 * One push per device of each (unique) person. A device the push service
 * says is gone (404/410) is deleted; any other refusal or a network error
 * only counts as failed. One bad device never stops the others.
 */
export async function sendPushToUsers(
  store: PushStore,
  deliver: PushDeliver,
  site: PushSite,
  userIds: string[],
  message: PushMessage,
): Promise<PushResult> {
  const unique = [...new Set(userIds)];
  const result: PushResult = { people: unique.length, devices: 0, sent: 0, failed: 0, removed: 0 };
  if (unique.length === 0) return result;

  const subs = await store.subscriptionsFor(unique, site);
  result.devices = subs.length;
  const gone: string[] = [];
  const ok: string[] = [];

  let next = 0;
  async function worker() {
    while (next < subs.length) {
      const s = subs[next++];
      try {
        const { status } = await deliver(s, message);
        if (status >= 200 && status < 300) ok.push(s.id);
        else if (status === 404 || status === 410) gone.push(s.id);
        else result.failed++;
      } catch {
        result.failed++;
      }
    }
  }
  await Promise.all(Array.from({ length: Math.min(CONCURRENCY, subs.length) }, worker));

  result.sent = ok.length;
  result.removed = gone.length;
  result.failed += gone.length;
  // The pushes have gone out: a hiccup tidying up must not read as a failed
  // send (the admin would send again and everyone would get it twice).
  try {
    if (gone.length) await store.deleteSubscriptions(gone);
  } catch (err) {
    console.error("Push: couldn't remove dead devices", err);
  }
  try {
    if (ok.length) await store.touchSubscriptions(ok);
  } catch (err) {
    console.error("Push: couldn't record device use", err);
  }
  return result;
}

/** Which site's subscriptions this Worker sends to; null (unknown origin) = send nothing. */
export function pushSiteFromOrigin(siteOrigin: string | undefined): PushSite | null {
  const role = siteRole(siteOrigin);
  if (!role) return null;
  return role.staging ? "staging" : "live";
}
