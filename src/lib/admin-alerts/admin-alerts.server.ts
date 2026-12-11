import { getSupabaseServiceRoleClient } from "@/lib/supabase/server";
import { sendPushToUsers } from "@/lib/push/push-core";
import { supabasePushStore } from "@/lib/push/push-store.server";
import { openPushDeliver } from "@/lib/push/push-deliver.server";
import { adminBadgeTypeFilter } from "@/lib/guild/member-alerts";
import {
  ADMIN_ALERT_PUSH,
  runAdminActivityCheck,
  type AdminAlertDeps,
  type AlertState,
  type WaitingRows,
} from "./admin-alerts-core";
import { adminAlertsShouldRun, alertRecipients } from "./admin-alerts-site";
import { updateWalletPass, walletPushConfig } from "./walletpush";

const ROW_CAP = 2000;

type Db = Awaited<ReturnType<typeof getSupabaseServiceRoleClient>>;
type IdRow = { id: string };

function ids(res: { data: unknown; error: unknown }): string[] {
  if (res.error) throw res.error;
  return ((res.data ?? []) as IdRow[]).map((r) => r.id);
}

async function loadWaiting(db: Db, since: string | null, now: Date): Promise<WaitingRows> {
  const [inquiries, help, alerts, listings, offers] = await Promise.all([
    db.from("inquiries").select("id").eq("status", "open").limit(ROW_CAP),
    db.from("support_messages").select("id").eq("status", "waiting").limit(ROW_CAP),
    db
      .from("member_notifications")
      .select("id")
      .eq("kind", "problem")
      .eq("status", "open")
      .or(adminBadgeTypeFilter(now))
      .limit(ROW_CAP),
    db
      .from("marketplace_listings")
      .select("id")
      .eq("review_status", "pending")
      .eq("status", "open")
      .limit(ROW_CAP),
    db.from("tap_card_member_offers").select("id").eq("draft_status", "pending").limit(ROW_CAP),
  ]);
  // First run: no `since`, so old applicants are not counted.
  const joins = since
    ? ids(
        await db
          .from("members")
          .select("id")
          .not("applied_via_join_at", "is", null)
          .gt("applied_via_join_at", since)
          .limit(ROW_CAP),
      )
    : [];
  return {
    inquiries: ids(inquiries),
    help: ids(help),
    alerts: ids(alerts),
    listings: ids(listings),
    offers: ids(offers),
    joins,
  };
}

/**
 * Quarter-hour check (live site only): when new items are waiting for the
 * owner, sends one phone push and one Wallet pass update. Never throws and
 * never emails.
 */
export async function checkAdminActivity(): Promise<void> {
  try {
    const { env } = await import("cloudflare:workers");
    const vars = env as unknown as Record<string, string | undefined>;
    if (!adminAlertsShouldRun(vars.SITE_ORIGIN)) return;
    const db = await getSupabaseServiceRoleClient();
    const recipients = alertRecipients(vars.ADMIN_ALERT_USER_IDS);

    const deps: AdminAlertDeps = {
      now: () => new Date(),
      async loadState(): Promise<AlertState | null> {
        const { data, error } = await db
          .from("admin_activity_alert_state")
          .select("last_checked_at, last_alert_at, seen_keys")
          .eq("singleton", true)
          .maybeSingle();
        if (error) throw error;
        if (!data) return null;
        const row = data as { last_checked_at: string; last_alert_at: string | null; seen_keys: string[] | null };
        return {
          lastCheckedAt: row.last_checked_at,
          lastAlertAt: row.last_alert_at,
          seenKeys: row.seen_keys ?? [],
        };
      },
      loadWaiting: (since) => loadWaiting(db, since, new Date()),
      async saveState(s) {
        const { error } = await db.from("admin_activity_alert_state").upsert(
          {
            singleton: true,
            last_checked_at: s.lastCheckedAt,
            last_alert_at: s.lastAlertAt,
            seen_keys: s.seenKeys,
          },
          { onConflict: "singleton" },
        );
        if (error) throw error;
      },
      async sendPush() {
        if (recipients.length === 0) {
          console.error("admin-alerts: no ADMIN_ALERT_USER_IDS -- skipping phone push");
          return;
        }
        const deliver = await openPushDeliver();
        if (!deliver) {
          console.error("admin-alerts: phone push keys missing -- skipping phone push");
          return;
        }
        await sendPushToUsers(supabasePushStore(db), deliver, "live", recipients, ADMIN_ALERT_PUSH);
      },
      async sendWallet(text) {
        const cfg = walletPushConfig(vars);
        if (!cfg) {
          console.error("admin-alerts: WalletPush settings missing");
          return;
        }
        try {
          await updateWalletPass(cfg, text);
        } catch (e) {
          // Message only: never log the request or its headers.
          console.error("admin-alerts: wallet update failed:", e instanceof Error ? e.message : "unknown error");
        }
      },
    };
    await runAdminActivityCheck(deps);
  } catch (e) {
    console.error("admin-alerts: check failed:", e instanceof Error ? e.message : e);
  }
}
