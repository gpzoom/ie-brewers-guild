import type { BroadcastAttachment } from "@/lib/guild/broadcast-core";
import type { PushSite } from "@/lib/push/push-core";

/**
 * Guild announcements (broadcasts) in the portal's Notifications (spec
 * 2026-12-09, "The bell"): every broadcast sent from this site after launch
 * whose audience included the business, sent since this person joined its
 * team. Staging and live share the table, so the site must match; rows
 * from before launch have no site and never show.
 */
export type AnnouncementRow = {
  id: string;
  site: string | null;
  status: string;
  sent_at: string;
  audience_member_ids: string[] | null;
  subject: string;
  body_html: string;
  attachments: BroadcastAttachment[];
  push_sent: number | null;
};

export type Announcement = {
  id: string;
  sentAt: string;
  title: string;
  bodyHtml: string;
  attachments: { filename: string; url: string }[];
  read: boolean;
};

const SHOWN = new Set(["sent", "sending"]);
// A failed send whose push went out still shows: the push told people to
// look in Notifications.

export function visibleAnnouncements(
  rows: AnnouncementRow[],
  v: { site: PushSite; memberId: string; joinedAt: string },
): AnnouncementRow[] {
  const joined = Date.parse(v.joinedAt);
  return rows
    .filter(
      (r) =>
        r.site === v.site &&
        (SHOWN.has(r.status) || (r.status === "failed" && (r.push_sent ?? 0) > 0)) &&
        Array.isArray(r.audience_member_ids) &&
        r.audience_member_ids.includes(v.memberId) &&
        Date.parse(r.sent_at) >= joined,
    )
    .sort((a, b) => Date.parse(b.sent_at) - Date.parse(a.sent_at));
}
