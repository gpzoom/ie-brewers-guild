import { createServerFn } from "@tanstack/react-start";
import { getRequest } from "@tanstack/react-start/server";
import {
  getSupabaseServerClientForRequest,
  getSupabaseServiceRoleClient,
} from "@/lib/supabase/server";
import { requireSuperAdmin } from "@/lib/auth/super-admin";
import { resolveEmailSiteUrl } from "@/lib/email/build-email-content";
import { sendBroadcastEmails } from "@/lib/guild/broadcast-send";
import { supabaseBroadcastStore } from "@/lib/guild/broadcast-store.server";
import { currentPushSite, supabasePushStore } from "@/lib/push/push-store.server";
import { openPushDeliver } from "@/lib/push/push-deliver.server";
import type { BroadcastAudience } from "@/lib/guild/broadcast-audience";
import type { PushResult } from "@/lib/push/push-core";
import { loadReachabilityCore, type Reachability } from "@/lib/guild/broadcast-reach";
import {
  addBroadcastAttachment,
  BROADCAST_FROM,
  cancelScheduledBroadcastCore,
  continueBroadcastCore,
  loadBroadcastPage,
  previewBroadcastAudienceCore,
  removeBroadcastAttachmentCore,
  saveBroadcastDraftCore,
  sendBroadcastTestCore,
  startBroadcastCore,
  stopBroadcastCore,
  type BroadcastAttachment,
  type BroadcastAttachmentRef,
  type BroadcastAudiencePreview,
  type BroadcastContinueResult,
  type BroadcastGate,
  type BroadcastMailer,
  type BroadcastPage,
  type BroadcastPushDeps,
  type BroadcastSendRequest,
  type BroadcastStartResult,
} from "@/lib/guild/broadcast-core";

/**
 * The Broadcast email screen's server side (docs/member-profiles.md,
 * "Super admin" > "Broadcast email screen"). Every function goes through
 * gateForRequest(): the super admin check on the SESSION client first, and
 * only then the service-role store -- the broadcast tables and bucket have
 * no client write access at all. The rules live in broadcast-core.ts; this
 * file exports only createServerFn values (vite.config.ts excludeFiles).
 */

/** Logs the original error for us, and gives the screen plain words instead. */
function fail(friendly: string, original: unknown): never {
  console.error(`Broadcast: ${friendly}`, original);
  throw new Error(friendly);
}

/** Super admin check on the session client, then (only then) the service-role store. */
async function gateForRequest(): Promise<BroadcastGate> {
  const sessionClient = await getSupabaseServerClientForRequest();
  return {
    requireSuperAdmin: (action) => requireSuperAdmin(sessionClient, action),
    openStore: async () => supabaseBroadcastStore(await getSupabaseServiceRoleClient()),
  };
}

function currentRequestUrl(): string | null {
  try {
    return getRequest().url;
  } catch {
    return null;
  }
}

// `cloudflare:workers` env resolves reliably only inside a createServerFn
// handler; openMailer is called from inside one, after the super admin check.
async function openMailer(): Promise<BroadcastMailer> {
  const { env } = await import("cloudflare:workers");
  const { RESEND_API_KEY: apiKey, HOURS_CONFIRM_SECRET: secret } = env as {
    RESEND_API_KEY?: string;
    HOURS_CONFIRM_SECRET?: string;
  };
  if (!apiKey) fail("Email isn't set up on this site. Nothing was sent.", "missing RESEND_API_KEY");
  if (!secret)
    fail("Email isn't set up on this site. Nothing was sent.", "missing HOURS_CONFIRM_SECRET");
  return {
    siteUrl: resolveEmailSiteUrl(currentRequestUrl()),
    unsubscribeSecret: secret,
    sendEmails: (p) => sendBroadcastEmails({ ...p, apiKey, from: BROADCAST_FROM }),
  };
}

// The push store opens the service-role client lazily, on first use, which
// the cores only reach after the super admin check.
async function pushDeps(): Promise<BroadcastPushDeps> {
  const store = async () => supabasePushStore(await getSupabaseServiceRoleClient());
  return {
    site: await currentPushSite(),
    openPush: openPushDeliver,
    pushStore: {
      subscriptionsFor: async (ids, site) => (await store()).subscriptionsFor(ids, site),
      deleteSubscriptions: async (ids) => (await store()).deleteSubscriptions(ids),
      touchSubscriptions: async (ids) => (await store()).touchSubscriptions(ids),
    },
  };
}

export type BroadcastDraftInput = BroadcastSendRequest;
export type {
  Reachability,
  BroadcastAttachment,
  BroadcastAttachmentRef,
  BroadcastAudiencePreview,
  BroadcastContinueResult,
  BroadcastPage,
  BroadcastStartResult,
};

export const getBroadcastPage = createServerFn({ method: "GET" }).handler(
  async (): Promise<BroadcastPage> => loadBroadcastPage(await gateForRequest()),
);

export const previewBroadcastAudience = createServerFn({ method: "POST" })
  .inputValidator((data: { audience: BroadcastAudience }) => ({ audience: data?.audience }))
  .handler(
    async ({ data }): Promise<BroadcastAudiencePreview> =>
      previewBroadcastAudienceCore(await gateForRequest(), data, await currentPushSite()),
  );

export const saveBroadcastDraft = createServerFn({ method: "POST" })
  .inputValidator((data: BroadcastSendRequest) => data)
  .handler(
    async ({ data }): Promise<{ ok: true }> => saveBroadcastDraftCore(await gateForRequest(), data),
  );

export const uploadBroadcastAttachment = createServerFn({ method: "POST" })
  .inputValidator((data: FormData) => data)
  .handler(async ({ data: formData }): Promise<BroadcastAttachment> => {
    const gate = await gateForRequest();
    // Gate before touching the upload, so a refused caller learns nothing.
    const actor = await gate.requireSuperAdmin("attach files to a broadcast");
    const file = formData.get("file");
    if (!(file instanceof File)) throw new Error("No file provided.");
    const bytes = new Uint8Array(await file.arrayBuffer());
    return addBroadcastAttachment(
      { requireSuperAdmin: async () => actor, openStore: gate.openStore },
      { name: file.name, type: file.type, bytes },
    );
  });

export const removeBroadcastAttachment = createServerFn({ method: "POST" })
  .inputValidator((data: { path: string }) => ({ path: data?.path }))
  .handler(
    async ({ data }): Promise<{ ok: true }> =>
      removeBroadcastAttachmentCore(await gateForRequest(), data),
  );

export const sendBroadcastTest = createServerFn({ method: "POST" })
  .inputValidator((data: Omit<BroadcastSendRequest, "audience">) => data)
  .handler(
    async ({ data }): Promise<{ sentTo: string; push?: PushResult | null }> =>
      sendBroadcastTestCore(await gateForRequest(), data, openMailer, await pushDeps()),
  );

// Sending is split across requests (Workers Free plan: 50 subrequests per
// request): start writes the record and sends nothing; the screen then calls
// continue, 10 people at a time, until it says done.
export const startBroadcast = createServerFn({ method: "POST" })
  .inputValidator((data: BroadcastSendRequest & { scheduledFor?: string | null }) => data)
  .handler(
    async ({ data }): Promise<BroadcastStartResult> =>
      startBroadcastCore(await gateForRequest(), data, openMailer, await pushDeps()),
  );

export const getReachability = createServerFn({ method: "GET" }).handler(
  async (): Promise<Reachability> => loadReachabilityCore(await gateForRequest(), await currentPushSite()),
);

export const cancelScheduledBroadcast = createServerFn({ method: "POST" })
  .inputValidator((data: { id: string }) => ({ id: data?.id }))
  .handler(
    async ({ data }): Promise<{ ok: true }> =>
      cancelScheduledBroadcastCore(await gateForRequest(), data),
  );

export const continueBroadcast = createServerFn({ method: "POST" })
  .inputValidator((data: { id: string }) => ({ id: data?.id }))
  .handler(
    async ({ data }): Promise<BroadcastContinueResult> =>
      continueBroadcastCore(await gateForRequest(), data, openMailer),
  );

// Mark as stopped: give up on an interrupted send (it can't be finished after this).
export const stopBroadcast = createServerFn({ method: "POST" })
  .inputValidator((data: { id: string }) => ({ id: data?.id }))
  .handler(
    async ({ data }): Promise<{ ok: true }> => stopBroadcastCore(await gateForRequest(), data),
  );
