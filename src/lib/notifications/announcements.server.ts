import { createServerFn } from "@tanstack/react-start";
import { getSupabaseServerClientForRequest } from "@/lib/supabase/server";
import { requireMemberSession } from "@/lib/auth/require-member-session.server";
import { requirePortalMember } from "@/lib/portal/portal-session.server";
import { currentPushSite } from "@/lib/push/push-store.server";
import { loadAnnouncements } from "./announcements-load.server";
import type { Announcement } from "./announcements";

/**
 * Guild announcements' server functions for Notifications (session checked
 * on every call). Exports only createServerFn values (vite.config.ts
 * excludeFiles); the loaders live in announcements-load.server.ts.
 */

const LIST_LIMIT = 30;

type Surface = "portal" | "admin";

/** Who's looking: a member (their own read marks) or a Guild admin editing as them (read-only). */
async function viewer(surface: Surface): Promise<{ memberId: string; userId: string | null }> {
  if (surface === "admin") return { memberId: (await requireMemberSession()).memberId, userId: null };
  const p = await requirePortalMember();
  return { memberId: p.memberId, userId: p.isImpersonating ? null : p.userId };
}

export const listAnnouncements = createServerFn({ method: "GET" })
  .inputValidator((d: { surface?: unknown } | undefined) => ({
    surface: (d?.surface === "admin" ? "admin" : "portal") as Surface,
  }))
  .handler(async ({ data }): Promise<Announcement[]> => {
    const v = await viewer(data.surface);
    return loadAnnouncements(v.memberId, v.userId, await currentPushSite(), LIST_LIMIT);
  });

export const markAnnouncementRead = createServerFn({ method: "POST" })
  .inputValidator((d: { id?: unknown }) => ({ id: typeof d?.id === "string" ? d.id : "" }))
  .handler(async ({ data }): Promise<{ ok: true }> => {
    const v = await viewer("portal");
    // A Guild admin editing as the member never marks the member's announcements read.
    if (!v.userId || !/^[0-9a-f-]{36}$/i.test(data.id)) return { ok: true };
    const supabase = await getSupabaseServerClientForRequest();
    const { error } = await supabase
      .from("broadcast_reads")
      .upsert({ user_id: v.userId, broadcast_id: data.id }, { onConflict: "user_id,broadcast_id", ignoreDuplicates: true });
    if (error) {
      console.error("markAnnouncementRead", error);
      throw new Error("Couldn't mark that as read. Try again.");
    }
    return { ok: true };
  });
