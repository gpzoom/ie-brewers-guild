import { getSupabaseServiceRoleClient } from "@/lib/supabase/server";
import { siteRole } from "@/lib/events/guest-stop-send";
import { BROADCAST_FROM, type BroadcastMailer } from "@/lib/guild/broadcast-core";
import { sendBroadcastEmails } from "@/lib/guild/broadcast-send";
import { runScheduledBroadcasts } from "@/lib/guild/broadcast-schedule";
import { supabaseBroadcastStore } from "@/lib/guild/broadcast-store.server";
import { openPushDeliver } from "@/lib/push/push-deliver.server";
import { pushSiteFromOrigin } from "@/lib/push/push-core";
import { supabasePushStore } from "@/lib/push/push-store.server";

/**
 * The 15-minute cron's scheduled broadcasts (src/server.ts). Which site this
 * Worker is comes from SITE_ORIGIN, never a request: each site sends only its
 * own scheduled rows, with its own push keys and its own links. Unknown
 * site: nothing is sent.
 */
export async function sendScheduledBroadcasts(): Promise<void> {
  try {
    const { env } = await import("cloudflare:workers");
    const vars = env as { SITE_ORIGIN?: string; RESEND_API_KEY?: string; HOURS_CONFIRM_SECRET?: string };
    const role = siteRole(vars.SITE_ORIGIN);
    const site = pushSiteFromOrigin(vars.SITE_ORIGIN);
    if (!role || !site) {
      console.error(`sendScheduledBroadcasts: unknown SITE_ORIGIN (${vars.SITE_ORIGIN ?? "not set"}) -- sending nothing`);
      return;
    }
    const apiKey = vars.RESEND_API_KEY;
    const secret = vars.HOURS_CONFIRM_SECRET;
    const mailer: BroadcastMailer | null =
      apiKey && secret
        ? {
            siteUrl: role.origin,
            unsubscribeSecret: secret,
            sendEmails: (p) => sendBroadcastEmails({ ...p, apiKey, from: BROADCAST_FROM }),
          }
        : null;
    const service = await getSupabaseServiceRoleClient();
    await runScheduledBroadcasts({
      store: supabaseBroadcastStore(service),
      mailer,
      deliver: await openPushDeliver(),
      pushStore: supabasePushStore(service),
      site,
      now: new Date(),
      maxBatches: 20,
    });
  } catch (err) {
    console.error("sendScheduledBroadcasts failed", err);
  }
}
