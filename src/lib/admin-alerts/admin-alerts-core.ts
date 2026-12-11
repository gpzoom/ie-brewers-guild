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
    hour: "numeric",
    minute: "2-digit",
  }).format(now);
  return `New Guild site activity at ${time}`;
}

export interface AdminAlertDeps {
  now(): Date;
  loadState(): Promise<AlertState | null>;
  loadWaiting(since: string | null): Promise<WaitingRows>;
  saveState(s: AlertState): Promise<void>;
  sendPush(): Promise<void>;
  sendWallet(text: string): Promise<void>;
}

export async function runAdminActivityCheck(
  deps: AdminAlertDeps,
): Promise<"first-run" | "nothing-new" | "alerted" | "too-soon"> {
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

  try {
    await deps.sendPush();
  } catch (e) {
    console.error("admin-alerts: push failed", e);
  }
  try {
    await deps.sendWallet(walletAlertText(now));
  } catch (e) {
    console.error("admin-alerts: wallet failed", e);
  }
  await deps.saveState({ lastCheckedAt: nowIso, lastAlertAt: nowIso, seenKeys: keys });
  return "alerted";
}
