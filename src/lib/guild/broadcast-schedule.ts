import { teamUserIds } from "@/lib/guild/broadcast-audience";
import {
  columnsToAudience,
  labelFor,
  resolveAudience,
  runBroadcastBatch,
  type BroadcastJobRow,
  type BroadcastMailer,
  type BroadcastStore,
} from "@/lib/guild/broadcast-core";
import { PUSH_TAP_URL, sendPushToUsers, type PushDeliver, type PushSite, type PushStore } from "@/lib/push/push-core";

export { parseScheduledFor } from "@/lib/guild/broadcast-when";

/**
 * The 15-minute cron's half of scheduled broadcasts (spec 2026-12-09). Each
 * site's cron sends only its own site's rows, with its own push keys:
 *  1. claim the due rows (scheduled -> sending, one winner per row);
 *  2. resolve the audience NOW (a member who published since drops out of a
 *     Draft nudge), record it, push to the team, then
 *  3. send email batches, up to maxBatches per run; a row with people left
 *     is picked up again by the next run.
 */
export async function runScheduledBroadcasts(deps: {
  store: BroadcastStore;
  mailer: BroadcastMailer | null;
  deliver: PushDeliver | null;
  pushStore: PushStore;
  site: PushSite | null;
  now: Date;
  maxBatches: number;
}): Promise<void> {
  const { store, site, now } = deps;
  if (!site) return;

  const claimed = await store.claimScheduled(site, now.toISOString());
  for (const row of claimed) {
    try {
      await startClaimed(row, deps, site);
    } catch (err) {
      console.error("Scheduled broadcast: couldn't start", row.id, err);
      // Not resolved yet (nothing went out): back to scheduled, so the next
      // run tries again instead of the row sitting in 'sending' forever.
      try {
        await store.unclaimScheduled(row.id);
      } catch (e) {
        console.error("Scheduled broadcast: couldn't put it back", row.id, e);
      }
    }
  }

  let batches = 0;
  // Only rows whose audience is already resolved: a row another run has just
  // claimed and is still resolving must not be mistaken for an empty send.
  const rows = (await store.cronSending(site)).filter((r) => Array.isArray(r.audience_member_ids));
  for (const listed of rows) {
    if (batches >= deps.maxBatches) break;
    const replyTo = await senderEmail(store, listed);
    if (!replyTo) {
      console.error("Scheduled broadcast: the sender has no email address", listed.id);
      continue;
    }
    const openMailer = async () => {
      if (!deps.mailer) throw new Error("Email isn't set up on this site.");
      return deps.mailer;
    };
    while (batches < deps.maxBatches) {
      const row = await store.getBroadcast(listed.id);
      if (!row || row.status !== "sending") break;
      batches++;
      try {
        const result = await runBroadcastBatch(store, openMailer, row, replyTo, row.sent_by_user_id ?? "");
        if (result.done) break;
      } catch (err) {
        console.error("Scheduled broadcast: a batch failed", listed.id, err);
        break;
      }
    }
  }
}

async function senderEmail(store: BroadcastStore, row: BroadcastJobRow): Promise<string | null> {
  if (!row.sent_by_user_id) return null;
  const emails = await store.emailsFor([row.sent_by_user_id]);
  return emails.get(row.sent_by_user_id)?.trim() || null;
}

async function startClaimed(
  row: BroadcastJobRow,
  deps: { store: BroadcastStore; deliver: PushDeliver | null; pushStore: PushStore; now: Date },
  site: PushSite,
): Promise<void> {
  const { store } = deps;
  const sendAs = row.send_as ?? "email";
  const withEmail = sendAs !== "push";
  const withPush = sendAs !== "email";

  const { recipients, matched, userRows } = await resolveAudience(store, columnsToAudience(row));
  const pending = withEmail ? recipients.map((r) => ({ userId: r.userId, email: r.email })) : [];
  await store.setResolved(row.id, {
    pending_recipients: pending,
    total_recipients: pending.length,
    audience_member_ids: matched.map((m) => m.id),
    sent_at: deps.now.toISOString(),
  });

  let pushSent = 0;
  let pushFailed = 0;
  if (withPush) {
    if (!deps.deliver) {
      console.error("Scheduled broadcast: push keys missing on this site; push skipped", row.id);
    } else {
      const result = await sendPushToUsers(deps.pushStore, deps.deliver, site, teamUserIds(matched, userRows), {
        title: row.push_title || "ISC Brewers Guild",
        body: row.push_body ?? "",
        url: PUSH_TAP_URL,
      });
      pushSent = result.sent;
      pushFailed = result.failed;
      await store.setPushCounts(row.id, result.sent, result.failed);
    }
  }

  // Nothing to email: done now (the batch loop would mark an empty send failed).
  if (pending.length === 0) {
    await store.advanceBroadcast(row.id, 0, {
      next_index: 0,
      recipient_count: 0,
      failed_emails: [],
      status: "sent",
      pending_recipients: [],
    });
    // Emails finish (and are logged) in the batch loop; this one is done now.
    await store.audit({
      actorUserId: row.sent_by_user_id ?? "",
      tableName: "broadcast_emails",
      rowId: row.id,
      action: "update",
      details: {
        subject: row.subject,
        recipient_count: 0,
        failed_count: 0,
        failed_emails: [],
        audience: await labelFor(store, columnsToAudience(row)).catch(() => ""),
        send_as: sendAs,
        push_sent: pushSent,
        push_failed: pushFailed,
      },
    });
  }
}
