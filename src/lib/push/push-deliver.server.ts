import { buildPushPayload } from "@block65/webcrypto-web-push";
import type { PushDeliver } from "@/lib/push/push-core";

/**
 * Real push delivery with this site's VAPID keys (Worker secrets
 * VAPID_PUBLIC_KEY / VAPID_PRIVATE_KEY; staging and live have their own
 * pair). null when the keys are missing: the caller refuses to send.
 */
export async function openPushDeliver(): Promise<PushDeliver | null> {
  const { env } = await import("cloudflare:workers");
  const vars = env as unknown as Record<string, string | undefined>;
  const publicKey = vars.VAPID_PUBLIC_KEY;
  const privateKey = vars.VAPID_PRIVATE_KEY;
  if (!publicKey || !privateKey) return null;
  return async (sub, message) => {
    const payload = await buildPushPayload(
      { data: message, options: { ttl: 86400, urgency: "high" } },
      { endpoint: sub.endpoint, expirationTime: null, keys: { p256dh: sub.p256dh, auth: sub.auth } },
      { subject: "https://iscbrewersguild.org", publicKey, privateKey },
    );
    const res = await fetch(sub.endpoint, payload);
    return { status: res.status };
  };
}

/** This site's public VAPID key (safe to send to the browser), or null. */
export async function pushPublicKey(): Promise<string | null> {
  const { env } = await import("cloudflare:workers");
  return (env as unknown as Record<string, string | undefined>).VAPID_PUBLIC_KEY || null;
}
