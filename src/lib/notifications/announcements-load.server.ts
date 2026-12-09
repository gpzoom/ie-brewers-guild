import { getSupabaseServiceRoleClient } from "@/lib/supabase/server";
import type { PushSite } from "@/lib/push/push-core";
import { visibleAnnouncements, type Announcement, type AnnouncementRow } from "./announcements";

/**
 * Guild announcements for the portal's Notifications and the bell. The
 * broadcast tables have no member read access, so this reads with the
 * service role AFTER the caller's session was checked (the exported server
 * functions in announcements.server.ts do that; these plain functions are
 * only called by server code that already did, e.g. the portal shell).
 */

const ATTACHMENT_URL_SECONDS = 3600;
const COUNT_WINDOW = 200;
const ROW_COLUMNS = "id, site, status, sent_at, audience_member_ids, subject, body_html, attachments, push_sent";

type Service = Awaited<ReturnType<typeof getSupabaseServiceRoleClient>>;

/** When this person joined the business's team; null = not on it. With no user: the team's earliest join. */
async function joinedAt(service: Service, memberId: string, userId: string | null): Promise<string | null> {
  let query = service.from("member_users").select("created_at").eq("member_id", memberId);
  if (userId) query = query.eq("user_id", userId);
  const { data, error } = await query.order("created_at", { ascending: true }).limit(1);
  if (error) {
    console.error("announcements: team lookup", error);
    return null;
  }
  return ((data ?? []) as { created_at: string }[])[0]?.created_at ?? null;
}

async function visibleRows(
  service: Service,
  memberId: string,
  userId: string | null,
  site: PushSite,
  limit: number,
): Promise<AnnouncementRow[]> {
  const joined = await joinedAt(service, memberId, userId);
  if (!joined) return [];
  const { data, error } = await service
    .from("broadcast_emails")
    .select(ROW_COLUMNS)
    .eq("site", site)
    .or("status.in.(sent,sending),and(status.eq.failed,push_sent.gt.0)")
    .contains("audience_member_ids", [memberId])
    .gte("sent_at", joined)
    .order("sent_at", { ascending: false })
    .limit(limit);
  if (error) {
    console.error("announcements: list", error);
    return [];
  }
  return visibleAnnouncements((data ?? []) as AnnouncementRow[], { site, memberId, joinedAt: joined });
}

async function readIds(service: Service, userId: string, ids: string[]): Promise<Set<string>> {
  if (ids.length === 0) return new Set();
  const { data, error } = await service
    .from("broadcast_reads")
    .select("broadcast_id")
    .eq("user_id", userId)
    .in("broadcast_id", ids);
  if (error) console.error("announcements: reads", error);
  return new Set(((data ?? []) as { broadcast_id: string }[]).map((r) => r.broadcast_id));
}

/** Newest first, with short-lived attachment links. userId null = read-only view (everything shows as read). */
export async function loadAnnouncements(
  memberId: string,
  userId: string | null,
  site: PushSite | null,
  limit: number,
): Promise<Announcement[]> {
  if (!site) return [];
  const service = await getSupabaseServiceRoleClient();
  const rows = await visibleRows(service, memberId, userId, site, limit);
  const read = userId ? await readIds(service, userId, rows.map((r) => r.id)) : null;
  return Promise.all(
    rows.map(async (r) => ({
      id: r.id,
      sentAt: r.sent_at,
      title: r.subject,
      bodyHtml: r.body_html,
      attachments: (
        await Promise.all(
          (Array.isArray(r.attachments) ? r.attachments : []).map(async (a) => {
            const { data } = await service.storage
              .from("broadcast-attachments")
              .createSignedUrl(a.path, ATTACHMENT_URL_SECONDS);
            return data?.signedUrl ? { filename: a.filename, url: data.signedUrl } : null;
          }),
        )
      ).filter((a): a is { filename: string; url: string } => a !== null),
      read: read ? read.has(r.id) : true,
    })),
  );
}

export async function countUnreadAnnouncements(
  memberId: string,
  userId: string,
  site: PushSite | null,
): Promise<number> {
  if (!site) return 0;
  try {
    const service = await getSupabaseServiceRoleClient();
    const rows = await visibleRows(service, memberId, userId, site, COUNT_WINDOW);
    const read = await readIds(service, userId, rows.map((r) => r.id));
    return rows.filter((r) => !read.has(r.id)).length;
  } catch (err) {
    // Never block the portal over the count.
    console.error("countUnreadAnnouncements", err);
    return 0;
  }
}

