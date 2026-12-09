import type { SupabaseClient } from "@supabase/supabase-js";
import { pushSiteFromOrigin, type PushSite, type PushStore, type StoredPushSubscription } from "@/lib/push/push-core";

function chunks<T>(items: T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += size) out.push(items.slice(i, i + size));
  return out;
}

/** push_subscriptions through the service-role client (callers check the session first). */
export function supabasePushStore(service: SupabaseClient): PushStore {
  return {
    async subscriptionsFor(userIds, site) {
      const out: StoredPushSubscription[] = [];
      for (const ids of chunks(userIds, 100)) {
        const { data, error } = await service
          .from("push_subscriptions")
          .select("id, user_id, endpoint, p256dh, auth")
          .eq("site", site)
          .in("user_id", ids);
        if (error) {
          console.error("Push: couldn't load devices", error);
          throw new Error("Couldn't load the phones to notify. Try again.");
        }
        for (const r of (data ?? []) as { id: string; user_id: string; endpoint: string; p256dh: string; auth: string }[])
          out.push({ id: r.id, userId: r.user_id, endpoint: r.endpoint, p256dh: r.p256dh, auth: r.auth });
      }
      return out;
    },
    async deleteSubscriptions(ids) {
      for (const part of chunks(ids, 100)) {
        const { error } = await service.from("push_subscriptions").delete().in("id", part);
        if (error) console.error("Push: couldn't remove gone devices", error);
      }
    },
    async touchSubscriptions(ids) {
      for (const part of chunks(ids, 100)) {
        const { error } = await service
          .from("push_subscriptions")
          .update({ last_used_at: new Date().toISOString() })
          .in("id", part);
        if (error) console.error("Push: couldn't mark devices used", error);
      }
    },
  };
}

/** Which site this Worker is (from SITE_ORIGIN, never the request host); null = send nothing. */
export async function currentPushSite(): Promise<PushSite | null> {
  const { env } = await import("cloudflare:workers");
  return pushSiteFromOrigin((env as { SITE_ORIGIN?: string }).SITE_ORIGIN);
}
