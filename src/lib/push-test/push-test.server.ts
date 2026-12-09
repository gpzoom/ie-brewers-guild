import { createServerFn } from "@tanstack/react-start";
import { buildPushPayload, type PushSubscription } from "@block65/webcrypto-web-push";
import { onStagingSite } from "@/lib/tap-card/tap-card-cookies.server";

/**
 * THROWAWAY push-notification trial (owner, 2026-12-09): staging only, no
 * database. A phone sends its own subscription and gets one fixed test
 * message back, so it can't be used to message anyone else or to send
 * arbitrary text. Remove with the rest of src/lib/push-test.
 */

/** Browser push services only (no fetching arbitrary URLs from the Worker). */
const PUSH_HOSTS = [
  /^fcm\.googleapis\.com$/,
  /^web\.push\.apple\.com$/,
  /\.push\.services\.mozilla\.com$/,
  /\.notify\.windows\.com$/,
];

function validSubscription(raw: unknown): PushSubscription | null {
  const s = raw as { endpoint?: unknown; keys?: { p256dh?: unknown; auth?: unknown } } | null;
  if (!s || typeof s.endpoint !== "string" || typeof s.keys?.p256dh !== "string" || typeof s.keys?.auth !== "string") {
    return null;
  }
  let url: URL;
  try {
    url = new URL(s.endpoint);
  } catch {
    return null;
  }
  if (url.protocol !== "https:" || !PUSH_HOSTS.some((h) => h.test(url.hostname))) return null;
  return { endpoint: s.endpoint, expirationTime: null, keys: { p256dh: s.keys.p256dh, auth: s.keys.auth } };
}

async function vapidVars(): Promise<{ publicKey?: string; privateKey?: string }> {
  const { env } = await import("cloudflare:workers");
  const vars = env as unknown as Record<string, string | undefined>;
  return { publicKey: vars.VAPID_PUBLIC_KEY, privateKey: vars.VAPID_PRIVATE_KEY };
}

export const getPushTestConfig = createServerFn({ method: "GET" }).handler(async () => {
  if (!onStagingSite()) return { enabled: false as const };
  const { publicKey } = await vapidVars();
  return publicKey ? { enabled: true as const, publicKey } : { enabled: false as const };
});

export const sendTestPush = createServerFn({ method: "POST" })
  .inputValidator((d: unknown) => d as { subscription: unknown; delaySeconds: number })
  .handler(async ({ data }) => {
    if (!onStagingSite()) return { ok: false as const, error: "Only on the staging site." };
    const subscription = validSubscription(data.subscription);
    if (!subscription) return { ok: false as const, error: "This browser's subscription wasn't recognized." };
    const { publicKey, privateKey } = await vapidVars();
    if (!publicKey || !privateKey) return { ok: false as const, error: "Push keys aren't set up on staging." };

    const delay = Math.min(Math.max(Number(data.delaySeconds) || 0, 0), 20);
    if (delay) await new Promise((r) => setTimeout(r, delay * 1000));

    const payload = await buildPushPayload(
      {
        data: {
          title: "ISC Brewers Guild",
          body: "Test: your profile is still in Draft. Tap to finish it.",
          url: "/push-test",
        },
        options: { ttl: 600, urgency: "high" },
      },
      subscription,
      { subject: "https://iscbrewersguild.org", publicKey, privateKey },
    );
    const res = await fetch(subscription.endpoint, payload);
    if (res.ok) return { ok: true as const };
    return { ok: false as const, error: `The push service answered ${res.status}.` };
  });
