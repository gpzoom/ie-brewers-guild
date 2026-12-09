import type { SupabaseClient } from "@supabase/supabase-js";
import {
  AUDIENCE_LOOKUP_FAILED,
  BROADCAST_ATTACHMENT_URL_SECONDS,
  collectUserEmails,
  COULDNT_START,
  LOST_CONTACT,
  type BroadcastDraftRow,
  type BroadcastJobRow,
  type BroadcastRecentRow,
  type BroadcastStore,
} from "@/lib/guild/broadcast-core";

/**
 * The broadcast tables through the service-role client (callers check the
 * super admin first, or are the cron). Shared by broadcast.server.ts and
 * broadcast-cron.server.ts.
 */

const BUCKET = "broadcast-attachments";
const DRAFT_COLUMNS =
  "audience_type, audience_filter, member_ids, subject, body_html, attachments, updated_at, send_as, push_title, push_body";
const RECENT_COLUMNS =
  "id, sent_at, subject, audience_type, audience_filter, member_ids, recipient_count, status, failed_emails, updated_at, next_index, total_recipients, send_as, push_sent, push_failed, scheduled_for";
const JOB_COLUMNS =
  "id, created_at, updated_at, subject, body_html, attachments, audience_type, audience_filter, member_ids, recipient_count, failed_emails, status, pending_recipients, next_index, total_recipients, sent_by_user_id, site, send_as, push_title, push_body, sent_by_cron, scheduled_for, push_sent, push_failed, audience_member_ids";

/** Logs Supabase's own error for us, and gives the screen plain words instead. */
function fail(friendly: string, original: unknown): never {
  console.error(`Broadcast: ${friendly}`, original);
  throw new Error(friendly);
}

const LOAD = "Couldn't load the broadcast screen. Try again.";
const AUDIENCE = AUDIENCE_LOOKUP_FAILED;

function chunks<T>(items: T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += size) out.push(items.slice(i, i + size));
  return out;
}

export function supabaseBroadcastStore(service: SupabaseClient): BroadcastStore {
  return {
    async getDraft() {
      const { data, error } = await service
        .from("broadcast_draft")
        .select(DRAFT_COLUMNS)
        .eq("id", true)
        .maybeSingle();
      if (error) fail("Couldn't load the draft. Try again.", error);
      return (data as BroadcastDraftRow | null) ?? null;
    },

    async saveDraft(row, userId) {
      const { error } = await service.from("broadcast_draft").upsert(
        {
          id: true,
          audience_type: row.audience_type,
          audience_filter: row.audience_filter,
          member_ids: row.member_ids,
          subject: row.subject,
          body_html: row.body_html,
          attachments: row.attachments,
          send_as: row.send_as ?? "email",
          push_title: row.push_title ?? "",
          push_body: row.push_body ?? "",
          updated_at: new Date().toISOString(),
          updated_by_user_id: userId,
        },
        { onConflict: "id" },
      );
      if (error) fail("Couldn't save the draft. Try again.", error);
    },

    async clearDraftIfSavedBy(savedBy) {
      const { error } = await service
        .from("broadcast_draft")
        .delete()
        .eq("id", true)
        .lte("updated_at", savedBy);
      if (error) fail("Couldn't clear the draft.", error);
    },

    async attachmentInUse(path) {
      const { data, error } = await service
        .from("broadcast_emails")
        .select("id")
        .contains("attachments", [{ path }])
        .limit(1);
      if (error) fail("Couldn't check that file. Try again.", error);
      return (data ?? []).length > 0;
    },

    async unsubscribedAmong(userIds) {
      const { data, error } = await service
        .from("broadcast_unsubscribes")
        .select("user_id")
        .in("user_id", userIds);
      if (error) fail(LOST_CONTACT, error);
      return new Set(((data ?? []) as { user_id: string }[]).map((r) => r.user_id));
    },

    async listRecent(limit) {
      const { data, error } = await service
        .from("broadcast_emails")
        .select(RECENT_COLUMNS)
        .order("sent_at", { ascending: false })
        .limit(limit);
      if (error) fail(LOAD, error);
      return (data ?? []) as BroadcastRecentRow[];
    },

    async listMembers() {
      const { data, error } = await service
        .from("members")
        .select("id, business_name, member_type, status")
        .in("status", ["published", "draft"]);
      if (error) fail(AUDIENCE, error);
      const members = (data ?? []) as {
        id: string;
        business_name: string;
        member_type: string;
        status: string;
      }[];
      const { data: links, error: linkError } = await service
        .from("member_categories")
        .select("member_id, category_id");
      if (linkError) fail(AUDIENCE, linkError);
      const byMember = new Map<string, string[]>();
      for (const link of (links ?? []) as { member_id: string; category_id: string }[]) {
        const list = byMember.get(link.member_id) ?? [];
        list.push(link.category_id);
        byMember.set(link.member_id, list);
      }
      return members.map((m) => ({ ...m, categoryIds: byMember.get(m.id) ?? [] }));
    },

    async listCategories() {
      const { data, error } = await service.from("categories").select("id, name");
      if (error) fail(LOAD, error);
      return (data ?? []) as { id: string; name: string }[];
    },

    async listMemberUsers(memberIds) {
      const rows = [];
      for (const ids of chunks(memberIds, 100)) {
        const { data, error } = await service
          .from("member_users")
          .select("member_id, user_id, role, created_at")
          .in("member_id", ids)
          .order("created_at", { ascending: true });
        if (error) fail(AUDIENCE, error);
        rows.push(
          ...((data ?? []) as {
            member_id: string;
            user_id: string;
            role: string | null;
            created_at: string;
          }[]),
        );
      }
      return rows;
    },

    // One listUsers call per 1000 accounts instead of one call per person:
    // keeps a send well under the Worker's subrequest limit.
    async emailsFor(userIds) {
      return collectUserEmails(userIds, async (page, perPage) => {
        const { data, error } = await service.auth.admin.listUsers({ page, perPage });
        return { users: data?.users ?? [], error };
      });
    },

    async unsubscribedUserIds() {
      const { data, error } = await service.from("broadcast_unsubscribes").select("user_id");
      if (error) fail(AUDIENCE, error);
      return new Set(((data ?? []) as { user_id: string }[]).map((r) => r.user_id));
    },

    async uploadAttachment(path, bytes, contentType) {
      const { error } = await service.storage
        .from(BUCKET)
        .upload(path, bytes, { contentType, upsert: false });
      if (error) fail("Couldn't upload that file. Try again.", error);
    },

    async removeAttachment(path) {
      const { error } = await service.storage.from(BUCKET).remove([path]);
      if (error) fail("Couldn't remove that file. Try again.", error);
    },

    async signAttachmentUrl(path) {
      const { data, error } = await service.storage
        .from(BUCKET)
        .createSignedUrl(path, BROADCAST_ATTACHMENT_URL_SECONDS);
      if (error || !data?.signedUrl)
        fail("Couldn't read an attachment. Remove it and attach it again.", error);
      return data.signedUrl;
    },

    async hasSendingSince(sinceIso) {
      const { data, error } = await service
        .from("broadcast_emails")
        .select("id")
        .eq("status", "sending")
        .gte("updated_at", sinceIso)
        .limit(1);
      if (error) fail(COULDNT_START, error);
      return (data ?? []).length > 0;
    },

    async insertBroadcast(row) {
      const { error } = await service.from("broadcast_emails").insert(row);
      if (error) fail(COULDNT_START, error);
    },

    async getBroadcast(id) {
      const { data, error } = await service
        .from("broadcast_emails")
        .select(JOB_COLUMNS)
        .eq("id", id)
        .maybeSingle();
      if (error) fail("Couldn't load that broadcast. Try again.", error);
      return (data as BroadcastJobRow | null) ?? null;
    },

    // Conditional on the row still being at fromIndex, so a batch is counted once.
    async advanceBroadcast(id, fromIndex, patch) {
      const { data, error } = await service
        .from("broadcast_emails")
        .update({ ...patch, updated_at: new Date().toISOString() })
        .eq("id", id)
        .eq("status", "sending")
        .eq("next_index", fromIndex)
        .select("id");
      if (error) fail(LOST_CONTACT, error);
      return (data ?? []).length > 0;
    },

    async audit(entry) {
      const { error } = await service.from("audit_log").insert({
        actor_user_id: entry.actorUserId,
        member_id: null,
        table_name: entry.tableName,
        row_id: entry.rowId,
        action: entry.action,
        details: entry.details,
      });
      // The send already happened; a logging failure is reported, never undone.
      if (error) console.error("Broadcast: couldn't write the audit row", error);
    },

    async pushReach(userIds, site) {
      const reached = new Set<string>();
      for (const ids of chunks(userIds, 100)) {
        const { data, error } = await service
          .from("push_subscriptions")
          .select("user_id")
          .eq("site", site)
          .in("user_id", ids);
        if (error) fail(AUDIENCE, error);
        for (const r of (data ?? []) as { user_id: string }[]) reached.add(r.user_id);
      }
      return { userIds: reached };
    },

    // One conditional update: only rows still 'scheduled' change, and only
    // the rows this call changed come back, so two cron runs never share one.
    async claimScheduled(site, nowIso) {
      const { data, error } = await service
        .from("broadcast_emails")
        .update({ status: "sending", updated_at: new Date().toISOString() })
        .eq("status", "scheduled")
        .eq("site", site)
        .lte("scheduled_for", nowIso)
        .select(JOB_COLUMNS);
      if (error) fail("Couldn't claim scheduled broadcasts.", error);
      return (data ?? []) as BroadcastJobRow[];
    },

    async unclaimScheduled(id) {
      const { error } = await service
        .from("broadcast_emails")
        .update({ status: "scheduled", updated_at: new Date().toISOString() })
        .eq("id", id)
        .eq("status", "sending")
        .is("audience_member_ids", null);
      if (error) fail("Couldn't put a scheduled broadcast back.", error);
    },

    async cronSending(site) {
      const { data, error } = await service
        .from("broadcast_emails")
        .select(JOB_COLUMNS)
        .eq("status", "sending")
        .eq("sent_by_cron", true)
        .eq("site", site)
        .order("created_at", { ascending: true });
      if (error) fail("Couldn't load scheduled broadcasts.", error);
      return (data ?? []) as BroadcastJobRow[];
    },

    async setResolved(id, patch) {
      const { error } = await service
        .from("broadcast_emails")
        .update({ ...patch, updated_at: new Date().toISOString() })
        .eq("id", id);
      if (error) fail("Couldn't record who a scheduled broadcast goes to.", error);
    },

    async setPushCounts(id, sent, failed) {
      const { error } = await service
        .from("broadcast_emails")
        .update({ push_sent: sent, push_failed: failed })
        .eq("id", id);
      if (error) fail("Couldn't record the phone notification counts.", error);
    },

    async unsubscribeDates() {
      const { data, error } = await service.from("broadcast_unsubscribes").select("user_id, created_at");
      if (error) fail(AUDIENCE, error);
      return new Map(
        ((data ?? []) as { user_id: string; created_at: string }[]).map((r) => [r.user_id, r.created_at]),
      );
    },

    async pushDeviceCounts(site) {
      const { data, error } = await service.from("push_subscriptions").select("user_id").eq("site", site);
      if (error) fail(AUDIENCE, error);
      const counts = new Map<string, number>();
      for (const r of (data ?? []) as { user_id: string }[]) counts.set(r.user_id, (counts.get(r.user_id) ?? 0) + 1);
      return counts;
    },

    async cancelScheduled(id) {
      const { data, error } = await service
        .from("broadcast_emails")
        .update({ status: "canceled", updated_at: new Date().toISOString() })
        .eq("id", id)
        .eq("status", "scheduled")
        .select("id");
      if (error) fail("Couldn't cancel that broadcast. Try again.", error);
      return (data ?? []).length > 0;
    },
  };
}

