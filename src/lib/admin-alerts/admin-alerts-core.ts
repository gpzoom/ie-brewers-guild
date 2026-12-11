/**
 * Pure decision logic for admin activity alerts: when the Guild site has new
 * items waiting for the owner, send one phone push and one Wallet pass update.
 * No I/O here; the caller supplies state storage and senders via AdminAlertDeps.
 */
import type { PushMessage } from "@/lib/push/push-core";

export type WaitingRows = {
  inquiries: string[];
  help: string[];
  alerts: string[];
  listings: string[];
  offers: string[];
  joins: string[];
};

export type AlertState = {
  lastCheckedAt: string;
  lastAlertAt: string | null;
  seenKeys: string[];
};

export const ADMIN_ALERT_PUSH: PushMessage = {
  title: "ISC Brewers Guild",
  body: "There's new activity on the Guild site that needs your attention.",
  url: "/guild",
};

/** Do not alert again within this long of the previous alert. */
const TOO_SOON_MS = 10 * 60 * 1000;

/** Message string only; never log raw error objects. */
export function errMessage(e: unknown): string {
  return (e as { message?: string })?.message ?? "unknown error";
}

export function waitingKeys(rows: WaitingRows): string[] {
  const keys = [
    ...rows.inquiries.map((id) => `inquiry:${id}`),
    ...rows.help.map((id) => `help:${id}`),
    ...rows.alerts.map((id) => `alert:${id}`),
    ...rows.listings.map((id) => `listing:${id}`),
    ...rows.offers.map((id) => `offer:${id}`),
    ...rows.joins.map((id) => `join:${id}`),
  ];
  return [...new Set(keys)].sort();
}

export function walletAlertText(now: Date): string {
  const time = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/Los_Angeles",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  }).format(now);
  return `New Guild site activity ${time}`;
}

export interface AdminAlertDeps {
  now(): Date;
  loadState(): Promise<AlertState | null>;
  loadWaiting(since: string | null): Promise<WaitingRows>;
  saveState(s: AlertState): Promise<void>;
  sendPush(): Promise<void>;
  sendWallet(text: string): Promise<void>;
  /**
   * Atomically takes the right to alert: true only if last_checked_at still
   * equals `prevLastCheckedAt`, so two overlapping checks cannot both send.
   */
  claim(prevLastCheckedAt: string, nowIso: string): Promise<boolean>;
}

export async function runAdminActivityCheck(
  deps: AdminAlertDeps,
): Promise<"first-run" | "nothing-new" | "alerted" | "too-soon" | "claimed-elsewhere"> {
  const state = await deps.loadState();
  // Take the check time before loading so rows arriving during the query are
  // not skipped by the next check's `since`.
  const now = deps.now();
  const rows = await deps.loadWaiting(state?.lastCheckedAt ?? null);
  const nowIso = now.toISOString();
  const keys = waitingKeys(rows);

  if (!state) {
    await deps.saveState({ lastCheckedAt: nowIso, lastAlertAt: null, seenKeys: keys });
    return "first-run";
  }

  const seen = new Set(state.seenKeys);
  const hasNew = keys.some((k) => !seen.has(k));
  if (!hasNew) {
    await deps.saveState({ lastCheckedAt: nowIso, lastAlertAt: state.lastAlertAt, seenKeys: keys });
    return "nothing-new";
  }

  if (state.lastAlertAt && now.getTime() - new Date(state.lastAlertAt).getTime() < TOO_SOON_MS) {
    return "too-soon";
  }

  if (!(await deps.claim(state.lastCheckedAt, nowIso))) return "claimed-elsewhere";

  try {
    await deps.sendPush();
  } catch (e) {
    console.error("admin-alerts: push failed:", errMessage(e));
  }
  try {
    await deps.sendWallet(walletAlertText(now));
  } catch (e) {
    console.error("admin-alerts: wallet failed:", errMessage(e));
  }
  await deps.saveState({ lastCheckedAt: nowIso, lastAlertAt: nowIso, seenKeys: keys });
  return "alerted";
}
