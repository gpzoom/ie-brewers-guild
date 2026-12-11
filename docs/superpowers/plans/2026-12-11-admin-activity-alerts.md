# Admin Activity Alerts Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Every 15 minutes the live site checks for new things that need a Guild admin and, if any, sends the owner one generic phone notification plus one WalletPush pass update.

**Architecture:** A pure core (`admin-alerts-core.ts`) decides "is anything new?" by comparing the set of currently-waiting item keys with the set saved at the last check. A tiny WalletPush client sends the pass update. A server file wires Supabase, the existing web-push code and Worker settings, and the `*/15` cron calls it on the live site only.

**Tech Stack:** TanStack Start on Cloudflare Workers, Supabase (service-role client), `@/lib/push` web push, WalletPush REST API, vitest.

**Spec:** docs/superpowers/specs/2026-12-11-admin-activity-alerts-design.md

## Global Constraints

- Live site only: run when `siteRole(SITE_ORIGIN)` is non-null and `staging === false`. Staging and live share one database.
- At most one alert per check (the cron runs every 15 minutes), and none if the last alert was under 10 minutes ago.
- Phone notification copy, exactly: title `ISC Brewers Guild`, body `There's new activity on the Guild site that needs your attention.`, url `/guild`.
- Wallet copy, exactly: `New Guild site activity <Mon> <d>, <h:mm AM/PM>` in `America/Los_Angeles` (e.g. `New Guild site activity Dec 11, 3:45 PM`; the date keeps the text different every time so Apple always notifies).
- WalletPush request: `PUT {WALLETPUSH_BASE_URL}/api/external/v1/passes/{PassTypeID}/{SerialNumber}/values/{Placeholder}`, headers `Authorization: Bearer {key}` and `Content-Type: application/json`, body `{"value": "<text>"}`. Path parts URI-encoded; trailing `/` on the base URL tolerated.
- Worker settings (live Worker, set as secrets): `WALLETPUSH_API_KEY`, `WALLETPUSH_BASE_URL`, `WALLETPUSH_PASS_TYPE_ID`, `WALLETPUSH_SERIAL_NUMBER`, `WALLETPUSH_PLACEHOLDER`, `ADMIN_ALERT_USER_IDS` (comma-separated auth user ids; owner only for now). Never print or log their values.
- No emails, no member-facing change. Never throws out of the cron.
- `db push` only with the owner's go-ahead. Live ships from a branch off origin/main (worktree + cherry-pick), never by merging staging.
- Commits: `git commit -F <file>`, ending `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.

## Review Focus

1. Staging's cron runs the same code against the shared DB → must do nothing on staging (test in Task 3).
2. First ever run, with dozens already waiting → saves the keys, sends nothing (Task 1).
3. A Marketplace listing declined then re-submitted (same id, back to pending) → alerts again, because its key left the set and came back (Task 1).
4. One source query fails → no alert and the saved state is untouched, so nothing is lost (Task 1).
5. WalletPush settings missing or WalletPush returns 401/500 → phone notification still sent, failure logged without the key (Tasks 1–2).

---

### Task 1: Pure core

**Files:**
- Create: `src/lib/admin-alerts/admin-alerts-core.ts`
- Test: `src/lib/admin-alerts/admin-alerts-core.test.ts`

**Interfaces:**
- Produces:
  - `type WaitingRows = { inquiries: string[]; help: string[]; alerts: string[]; listings: string[]; offers: string[]; joins: string[] }` (ids)
  - `waitingKeys(rows: WaitingRows): string[]` → `"inquiry:<id>" | "help:<id>" | "alert:<id>" | "listing:<id>" | "offer:<id>" | "join:<id>"`, sorted, unique.
  - `type AlertState = { lastCheckedAt: string; lastAlertAt: string | null; seenKeys: string[] }`
  - `ADMIN_ALERT_PUSH: PushMessage` (Global Constraints copy)
  - `walletAlertText(now: Date): string`
  - `interface AdminAlertDeps { now(): Date; loadState(): Promise<AlertState | null>; loadWaiting(since: string | null): Promise<WaitingRows>; saveState(s: AlertState): Promise<void>; sendPush(): Promise<void>; sendWallet(text: string): Promise<void> }`
  - `runAdminActivityCheck(deps: AdminAlertDeps): Promise<"first-run" | "nothing-new" | "alerted" | "too-soon">`

Rules for `runAdminActivityCheck`: load state; load waiting with `since = state?.lastCheckedAt ?? null` (any throw propagates, nothing saved); no state → save `{lastCheckedAt: now, lastAlertAt: null, seenKeys: keys}` → `"first-run"`. New = keys not in `seenKeys`. None → save keys + lastCheckedAt → `"nothing-new"`. New but `lastAlertAt` < 10 min ago → save nothing → `"too-soon"`. Otherwise call `sendPush()` and `sendWallet(walletAlertText(now))` independently (each caught + `console.error`), then save keys, lastCheckedAt and lastAlertAt = now → `"alerted"`.

- [ ] **Step 1: Write the failing tests** (fake deps recording calls):
  - `waitingKeys` prefixes, dedupes and sorts: `{inquiries:["b","a"], help:[], alerts:["a"], listings:[], offers:[], joins:["a"]}` → `["alert:a","inquiry:a","inquiry:b","join:a"]`.
  - `walletAlertText(new Date("2026-12-11T23:45:00Z"))` → `"New Guild site activity Dec 11, 3:45 PM"`.
  - first run with 3 waiting → `"first-run"`, no push, no wallet, state saved with the 3 keys.
  - same keys as seen → `"nothing-new"`, no sends, lastCheckedAt updated.
  - one new key → `"alerted"`, push called once, wallet called once with the text, lastAlertAt = now.
  - key `listing:x` in seen at check 1, absent at check 2, present at check 3 → check 3 is `"alerted"` (Review Focus 3).
  - new key but lastAlertAt 5 min ago → `"too-soon"`, no sends, saveState not called.
  - `loadWaiting` throws → rejects, saveState not called (Review Focus 4).
  - `sendWallet` throws → push still called, result `"alerted"`, state saved (Review Focus 5).
- [ ] **Step 2:** `npx vitest run src/lib/admin-alerts/admin-alerts-core.test.ts` — Expected: FAIL (module not found).
- [ ] **Step 3:** Implement the file per Interfaces and rules. Wallet time: `Intl.DateTimeFormat("en-US", { timeZone: "America/Los_Angeles", hour: "numeric", minute: "2-digit" })`.
- [ ] **Step 4:** Re-run — Expected: all PASS.
- [ ] **Step 5:** Commit `feat(admin-alerts): decide when to alert the owner about new admin activity`.

### Task 2: WalletPush client

**Files:**
- Create: `src/lib/admin-alerts/walletpush.ts`
- Test: `src/lib/admin-alerts/walletpush.test.ts`

**Interfaces:**
- Produces:
  - `type WalletPushConfig = { apiKey: string; baseUrl: string; passTypeId: string; serialNumber: string; placeholder: string }`
  - `walletPushConfig(vars: Record<string, string | undefined>): WalletPushConfig | null` — null if any of the five `WALLETPUSH_*` settings is blank.
  - `updateWalletPass(cfg: WalletPushConfig, value: string, fetchFn?: typeof fetch): Promise<void>` — throws `Error("WalletPush update failed: HTTP <status>")` on non-2xx (message never contains the key).

- [ ] **Step 1: Failing tests:** config null when one var missing; request built exactly (method PUT, URL with `https://wp.example.com/` base trailing slash trimmed and `pass.org.example`/`ABC 1`/`Push_Message` encoded → `.../passes/pass.org.example/ABC%201/values/Push_Message`, both headers, body `{"value":"hi"}`); 401 response → rejects with `HTTP 401` and the message does not include the api key.
- [ ] **Step 2:** Run — Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run — Expected: PASS.
- [ ] **Step 5:** Commit `feat(admin-alerts): WalletPush pass update client`.

### Task 3: Database, server wiring, cron

**Files:**
- Create: `supabase/migrations/20261211100000_admin_activity_alerts.sql`
- Create: `src/lib/admin-alerts/admin-alerts.server.ts`
- Create: `src/lib/admin-alerts/admin-alerts-site.ts` + `admin-alerts-site.test.ts`
- Modify: `src/server.ts` (`*/15` branch: `ctx.waitUntil(checkAdminActivity())`, independent of the calendar chain)

**Interfaces:**
- Consumes: Task 1 `runAdminActivityCheck`, `ADMIN_ALERT_PUSH`; Task 2 `walletPushConfig`, `updateWalletPass`; `sendPushToUsers`, `supabasePushStore`, `openPushDeliver`, `siteRole`, `adminBadgeTypeFilter`.
- Produces: `checkAdminActivity(): Promise<void>` (never throws); `adminAlertsShouldRun(siteOrigin: string | undefined): boolean`; `alertRecipients(raw: string | undefined): string[]`.

Migration: `create table public.admin_activity_alert_state (singleton boolean primary key default true check (singleton), last_checked_at timestamptz not null, last_alert_at timestamptz, seen_keys text[] not null default '{}')`, RLS enabled, no policies (service key only). Comment header citing the spec.

`loadWaiting(since)` queries (service client, `.limit(2000)` each, any error throws):
- `inquiries` id where status `open`; `support_messages` id where status `waiting`;
- `member_notifications` id where kind `problem`, status `open`, `.or(adminBadgeTypeFilter(now))`;
- `marketplace_listings` id where review_status `pending` and status `open`;
- `tap_card_member_offers` id where draft_status `pending`;
- `members` id where `applied_via_join_at` not null and, when `since` is set, `applied_via_join_at > since` (when null: `[]`, so the first run doesn't count old applicants).

`sendPush`: `openPushDeliver()` null → log and return; else `sendPushToUsers(store, deliver, "live", recipients, ADMIN_ALERT_PUSH)`. `sendWallet`: config null → log "WalletPush settings missing" and return. Recipients empty → log and skip push.

- [ ] **Step 1: Failing tests** in `admin-alerts-site.test.ts`: `adminAlertsShouldRun("https://iscbrewersguild.org")` true; staging origin (`https://ie-brewers-guild-staging.boblelle77.workers.dev`) false; undefined false. `alertRecipients(" a , ,b ")` → `["a","b"]`; undefined → `[]`.
- [ ] **Step 2:** Run — Expected: FAIL.
- [ ] **Step 3:** Implement the site helpers, the server file and the migration; hook the cron.
- [ ] **Step 4:** `npx vitest run src/lib/admin-alerts` PASS; `npx tsc --noEmit` clean; `npm test` all pass; `npm run build` succeeds.
- [ ] **Step 5:** Commit `feat(admin-alerts): live-site quarter-hour check sends owner phone + Wallet alert`.

### Task 4: Ship (owner steps marked)

- [ ] Push staging (code is inert there by design).
- [ ] **Owner go-ahead**, then `npx supabase db push` for the one migration.
- [ ] Owner gives the non-secret WalletPush values (domain, PassTypeID, SerialNumber, placeholder name); set them, `ADMIN_ALERT_USER_IDS` (owner's user id from `profiles`) and `WALLETPUSH_API_KEY` (owner pastes it into the Cloudflare dashboard or via a prompt that never echoes it) on the **live** Worker. Check SITE_ORIGIN is still set afterwards.
- [ ] Branch off origin/main in a worktree, cherry-pick the Task 1–3 commits, `npm test` + `npm run build` there, owner's word, then merge to main and push. Clean up the worktree (junction first).
- [ ] Verify on live by behavior: after the first quarter hour (first run, silent), submit nothing real — ask the owner to make a harmless admin-visible item (e.g. a test Help message from their own account) and confirm both alerts arrive within 15 minutes; delete the test item.
- [ ] Memory: save a project note (spec/plan paths, settings names, live-only).
