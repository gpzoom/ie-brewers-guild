import { createServerFn } from "@tanstack/react-start";
import { getSupabaseServerClientForRequest, getSupabaseServiceRoleClient } from "@/lib/supabase/server";
import { requireMemberSession } from "@/lib/auth/require-member-session.server";
import { requirePortalMember } from "@/lib/portal/portal-session.server";
import { parseSubscription } from "@/lib/push/push-setup";
import { currentPushSite } from "@/lib/push/push-store.server";
import { pushPublicKey } from "@/lib/push/push-deliver.server";

/**
 * Turning phone notifications on and off for one device, from the portal's
 * Notifications card. A member saves and removes only their own devices,
 * through their own session (RLS). A Guild admin editing as a member sees
 * the team's device count but can't turn anything on for them. This file
 * exports only createServerFn values (vite.config.ts excludeFiles).
 */

type Surface = "portal" | "admin";
export type PushDevice = { id: string; label: string; createdAt: string };
export type PushSetup = { publicKey: string | null; readOnly: boolean; myDevices: PushDevice[] };

const MEMBER_ONLY = "Phone notifications can only be turned on by the member.";

async function viewer(surface: Surface): Promise<{ memberId: string; userId: string; readOnly: boolean }> {
  if (surface === "admin") {
    const s = await requireMemberSession();
    return { memberId: s.memberId, userId: s.userId, readOnly: true };
  }
  const p = await requirePortalMember();
  return { memberId: p.memberId, userId: p.userId, readOnly: p.isImpersonating };
}

type DeviceRow = { id: string; device_label: string; created_at: string };
const toDevice = (r: DeviceRow): PushDevice => ({ id: r.id, label: r.device_label, createdAt: r.created_at });

export const getPushSetup = createServerFn({ method: "GET" })
  .inputValidator((d: { surface?: unknown } | undefined) => ({
    surface: (d?.surface === "admin" ? "admin" : "portal") as Surface,
  }))
  .handler(async ({ data }): Promise<PushSetup> => {
    const v = await viewer(data.surface);
    const site = await currentPushSite();
    const publicKey = site ? await pushPublicKey() : null;
    if (!site) return { publicKey: null, readOnly: v.readOnly, myDevices: [] };

    if (v.readOnly) {
      // Editing as the member: show the team's devices on this site (read-only).
      const service = await getSupabaseServiceRoleClient();
      const { data: team } = await service.from("member_users").select("user_id").eq("member_id", v.memberId);
      const ids = ((team ?? []) as { user_id: string }[]).map((r) => r.user_id);
      if (ids.length === 0) return { publicKey, readOnly: true, myDevices: [] };
      const { data: rows, error } = await service
        .from("push_subscriptions")
        .select("id, device_label, created_at")
        .eq("site", site)
        .in("user_id", ids);
      if (error) console.error("getPushSetup: team devices", error);
      return { publicKey, readOnly: true, myDevices: ((rows ?? []) as DeviceRow[]).map(toDevice) };
    }

    const supabase = await getSupabaseServerClientForRequest();
    const { data: rows, error } = await supabase
      .from("push_subscriptions")
      .select("id, device_label, created_at")
      .eq("site", site)
      .eq("user_id", v.userId)
      .order("created_at", { ascending: true });
    if (error) console.error("getPushSetup: my devices", error);
    return { publicKey, readOnly: false, myDevices: ((rows ?? []) as DeviceRow[]).map(toDevice) };
  });

export const savePushSubscription = createServerFn({ method: "POST" })
  .inputValidator((d: { subscription: unknown; label: unknown }) => ({
    subscription: d?.subscription,
    label: typeof d?.label === "string" ? d.label.slice(0, 40) : "",
  }))
  .handler(async ({ data }): Promise<{ ok: true }> => {
    const v = await viewer("portal");
    if (v.readOnly) throw new Error(MEMBER_ONLY);
    const site = await currentPushSite();
    if (!site) throw new Error("Phone notifications aren't set up on this site.");
    const sub = parseSubscription(data.subscription);
    if (!sub) throw new Error("This browser's notification setup wasn't recognized. Try again.");

    const supabase = await getSupabaseServerClientForRequest();
    // The same browser can re-subscribe (new keys) or move to another person
    // on a shared device: drop this person's old row for the endpoint first,
    // then add it fresh. Another person's row for the endpoint is removed by
    // the service client (the device now belongs to whoever turned it on).
    const service = await getSupabaseServiceRoleClient();
    const { error: delError } = await service.from("push_subscriptions").delete().eq("endpoint", sub.endpoint);
    if (delError) {
      console.error("savePushSubscription: clear old", delError);
      throw new Error("Couldn't turn on notifications. Try again.");
    }
    const { error } = await supabase.from("push_subscriptions").insert({
      user_id: v.userId,
      site,
      endpoint: sub.endpoint,
      p256dh: sub.p256dh,
      auth: sub.auth,
      device_label: data.label,
    });
    if (error) {
      console.error("savePushSubscription", error);
      throw new Error("Couldn't turn on notifications. Try again.");
    }
    return { ok: true };
  });

export const removePushSubscription = createServerFn({ method: "POST" })
  .inputValidator((d: { endpoint: unknown }) => ({ endpoint: typeof d?.endpoint === "string" ? d.endpoint : "" }))
  .handler(async ({ data }): Promise<{ ok: true }> => {
    const v = await viewer("portal");
    if (v.readOnly) throw new Error(MEMBER_ONLY);
    if (!data.endpoint) return { ok: true };
    const supabase = await getSupabaseServerClientForRequest();
    const { error } = await supabase
      .from("push_subscriptions")
      .delete()
      .eq("endpoint", data.endpoint)
      .eq("user_id", v.userId);
    if (error) {
      console.error("removePushSubscription", error);
      throw new Error("Couldn't turn off notifications. Try again.");
    }
    return { ok: true };
  });
