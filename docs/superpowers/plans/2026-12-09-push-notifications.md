# Member Push Notifications Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The owner sends short push notifications (alone or with the email) from Guild → Broadcast, now or scheduled; members turn them on from the portal; every announcement also lands in the portal's Notifications ("bell").

**Architecture:** A site-scoped `push_subscriptions` table plus a small push core (`src/lib/push/`) that any sender can call. The existing broadcast engine (`src/lib/guild/broadcast-*`) gains send-as, push fields, a Draft audience, scheduling run by the 15-minute cron, and a "Who's reachable" panel. Broadcast rows double as the announcements the portal lists, filtered by site, audience and team-join date.

**Tech Stack:** TanStack Start on Cloudflare Workers, Supabase (Postgres + RLS, pgTAP via `npm run test:db`), Vitest, `@block65/webcrypto-web-push@2.0.0`.

**Spec:** `docs/superpowers/specs/2026-12-09-push-notifications-design.md`

## Global Constraints

- **Branch:** work in a worktree on branch `push-notifications` cut from `origin/main` (never merge staging into main before the Scan Pass "go"). Staging gets it by merging this branch into `staging`; live by `git push origin push-notifications:main`, **only on the owner's word**.
- **Worktree setup/teardown** (memory "Worktree junction wipes node_modules"): node_modules junction via PowerShell `cmd /c mklink /J`, copy `.env` and `supabase/.temp`; at the end `rmdir` the junction **before** `git worktree remove --force`.
- **Database push needs the owner's go-ahead.** Staging and live share one database.
- **Secrets:** never print, never write to a file, never tail unfiltered. Upload with Node `execSync(..., { input })`.
- **No messages to real members from testing.** Test pushes only to the owner's own devices; test broadcasts only to Sample members.
- Site text in US English. Commit messages via `git commit -F <file>`, ending with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
- `npm run build` must pass before every push (import-protection allowlist in `vite.config.ts`: every new `*.server.ts` file that a route or component imports directly must be listed there).
- Constants (exact): `PUSH_TITLE_MAX = 50`, `PUSH_BODY_MAX = 150` (counted in characters, i.e. code points), `DEFAULT_PUSH_TITLE = "ISC Brewers Guild"`, push tap URL `"/portal/notifications"`, Home Screen app name `"ISC Brewers Guild"`, short name `"ISC Guild"`.
- Which site a Worker is comes from `siteRole(env.SITE_ORIGIN)` (`src/lib/events/guest-stop-send.ts`), never from the request host, so request handlers and the cron agree. `null` (unknown origin) means send nothing.

## Review Focus

1. **One person on two businesses' teams** (or listed twice) must get one push per device, not two. Test in Task 2 (`sendPushToUsers dedupes users`) and Task 6 (`teamUserIds dedupes`).
2. **A dead or refusing device** (404/410, or a network error) must not stop the others; 404/410 deletes that subscription, other failures only count as failed. Test in Task 2.
3. **Two cron runs at once, or the other site's cron,** must never send a scheduled broadcast twice or with the wrong keys. Test in Task 7 (`claim is site-scoped and single-winner`).
4. **A teammate added after an announcement, or removed from the team,** must not see it, and a staging announcement never shows on live. Test in Task 9 (`visibleAnnouncements` cases).
5. **Push text with emoji or accented letters near the limit** must count characters, not bytes, and a push send with an empty message is refused. Test in Task 6.

---

### Task 0: Worktree and dependency

**Files:** `package.json`, `package-lock.json`

- [ ] **Step 1:** `git fetch`, then `git worktree add ../ie-brewers-guild-push -b push-notifications origin/main`; junction node_modules (PowerShell `cmd /c mklink /J`), copy `.env` and `supabase/.temp`.
- [ ] **Step 2:** `npm install @block65/webcrypto-web-push@2.0.0` (in the worktree; the junction means this also updates the shared node_modules, which already has it).
- [ ] **Step 3:** `npm test` and `npm run build`. Expected: all pass (record the test count in the ledger).
- [ ] **Step 4:** Commit `chore(push): add web push library`.

### Task 1: Database

**Files:**
- Create: `supabase/migrations/20261210100000_push_notifications.sql`
- Create: `supabase/tests/push_notifications.test.sql`
- Modify: `src/lib/supabase/types.ts` (row types for the new table and columns)

**Interfaces — Produces (exact names):**
- Table `public.push_subscriptions`: `id uuid pk default gen_random_uuid()`, `user_id uuid not null references auth.users on delete cascade`, `site text not null check (site in ('live','staging'))`, `endpoint text not null unique`, `p256dh text not null`, `auth text not null`, `device_label text not null default ''`, `created_at timestamptz not null default now()`, `last_used_at timestamptz`. RLS on: a user may `select` and `delete` rows where `user_id = auth.uid()`; `insert` allowed only `with check (user_id = auth.uid())`; no update policy. Index on `(site, user_id)`.
- Table `public.broadcast_reads`: `user_id uuid references auth.users on delete cascade`, `broadcast_id uuid references public.broadcast_emails on delete cascade`, `read_at timestamptz not null default now()`, pk `(user_id, broadcast_id)`. RLS on: user may `select`/`insert` own rows only.
- `broadcast_emails` new columns: `site text check (site in ('live','staging'))` (null = sent before launch; never shown in the bell), `send_as text not null default 'email' check (send_as in ('email','push','both'))`, `push_title text`, `push_body text`, `scheduled_for timestamptz`, `sent_by_cron boolean not null default false`, `push_sent integer not null default 0`, `push_failed integer not null default 0`, `audience_member_ids uuid[]` (businesses matched when the send started). Status check becomes `('scheduled','sending','sent','failed','canceled')`. Audience-type check (both `broadcast_emails` and `broadcast_draft`) gains `'draft'`.
- `broadcast_draft` new columns: `send_as text not null default 'email'` (same check), `push_title text not null default ''`, `push_body text not null default ''`.
- Index on `broadcast_emails (site, status, scheduled_for)`.

- [ ] **Step 1: Write the failing pgTAP test** (pattern: `supabase/tests/support_messages.test.sql`, `\ir _fixtures.psql`, rolled back). Assertions:
  - user A (authenticated as A) can insert a subscription for A; inserting one for B throws `42501`;
  - A selects only A's rows (count = 1 when B also has one); A can delete A's row; A's delete of B's row affects 0 rows;
  - `site = 'other'` throws `23514`; duplicate `endpoint` throws `23505`;
  - `broadcast_emails.status = 'scheduled'` and `audience_type = 'draft'` insert OK (as postgres); `send_as = 'sms'` throws `23514`;
  - A can insert/select own `broadcast_reads`, not B's.
- [ ] **Step 2:** Run `npm run test:db` against the local stack only if one is set up; otherwise the test can only run after the push. Expected before migration: FAIL (relation does not exist).
- [ ] **Step 3:** Write the migration.
- [ ] **Step 4: STOP — ask the owner for the database go-ahead** (in plain words: "two new tables for phone notifications and read marks, plus new columns on the announcements table; nothing existing changes"). On yes: `npx supabase db push`; then `npm run test:db`. Expected: PASS.
- [ ] **Step 5:** Add row types to `src/lib/supabase/types.ts`; `npx tsc --noEmit`. Commit `feat(push): tables for phone notifications and announcement reads`.

### Task 2: Push core

**Files:**
- Create: `src/lib/push/push-core.ts`, `src/lib/push/push-core.test.ts`
- Create: `src/lib/push/push-deliver.server.ts`
- Create: `src/lib/push/push-store.server.ts`

**Interfaces — Produces:**
```ts
// push-core.ts
export type PushSite = "live" | "staging";
export type StoredPushSubscription = { id: string; userId: string; endpoint: string; p256dh: string; auth: string };
export type PushMessage = { title: string; body: string; url: string };
export interface PushStore {
  subscriptionsFor(userIds: string[], site: PushSite): Promise<StoredPushSubscription[]>;
  deleteSubscriptions(ids: string[]): Promise<void>;
  touchSubscriptions(ids: string[]): Promise<void>; // last_used_at = now()
}
export type PushDeliver = (sub: StoredPushSubscription, message: PushMessage) => Promise<{ status: number }>;
export type PushResult = { people: number; devices: number; sent: number; failed: number; removed: number };
export async function sendPushToUsers(
  store: PushStore, deliver: PushDeliver, site: PushSite, userIds: string[], message: PushMessage,
): Promise<PushResult>;
export function pushSiteFromOrigin(siteOrigin: string | undefined): PushSite | null; // via siteRole

// push-deliver.server.ts
export async function openPushDeliver(): Promise<PushDeliver | null>; // null when VAPID keys missing
// push-store.server.ts
export function supabasePushStore(service: SupabaseClient): PushStore;
export async function currentPushSite(): Promise<PushSite | null>; // reads env.SITE_ORIGIN
```

- [ ] **Step 1: Write the failing tests** in `push-core.test.ts` with a fake store and fake deliver:
  - `sends to every device of every user once`: users [u1, u1, u2], u1 has 2 devices, u2 has 1 → deliver called 3 times; result `{ people: 2, devices: 3, sent: 3, failed: 0, removed: 0 }`.
  - `dedupes users` (Review Focus 1): userIds with repeats → `subscriptionsFor` receives unique ids.
  - `removes gone devices and keeps going` (Review Focus 2): statuses 410, 404, 500, thrown error, 201 → `removed: 2`, `failed: 4`, `sent: 1`; `deleteSubscriptions` called with the 404/410 ids only; `touchSubscriptions` with the 201 id.
  - `no users → no store call`, returns zeros.
  - `pushSiteFromOrigin`: live origin → "live", staging origin → "staging", `undefined`/other → null.
- [ ] **Step 2:** `npx vitest run src/lib/push/push-core.test.ts` → FAIL (module not found).
- [ ] **Step 3:** Implement. `sendPushToUsers` sends with bounded concurrency (10 at a time). `openPushDeliver` builds the payload with `buildPushPayload({ data: message, options: { ttl: 86400, urgency: "high" } }, sub, { subject: "https://iscbrewersguild.org", publicKey, privateKey })` from `env.VAPID_PUBLIC_KEY`/`env.VAPID_PRIVATE_KEY`, then `fetch(endpoint, payload)`; returns `{ status }`.
- [ ] **Step 4:** Tests PASS. Commit `feat(push): send to a list of users, site-scoped, dropping dead devices`.

### Task 3: Subscribing and the setup guide logic

**Files:**
- Create: `src/lib/push/push-setup.ts`, `src/lib/push/push-setup.test.ts`
- Create: `src/lib/push/push-subscribe.server.ts`
- Modify: `vite.config.ts` (allowlist `src/lib/push/push-subscribe.server.ts`)

**Interfaces — Produces:**
```ts
// push-setup.ts (pure, used by the card)
export type PushSetupKind =
  | "turn-on"          // can subscribe here (Android, computer, or iPhone Home Screen app)
  | "ios-safari" | "ios-chrome" | "ios-other" // iPhone/iPad in a browser: Home Screen steps
  | "blocked" | "unsupported";
export function pushSetupKind(i: {
  userAgent: string; maxTouchPoints: number; standalone: boolean; supportsPush: boolean;
  permission: "default" | "granted" | "denied";
}): PushSetupKind;
export function deviceLabel(userAgent: string, maxTouchPoints: number): string; // e.g. "iPhone · Chrome"
export const PUSH_HOSTS: RegExp[]; // fcm.googleapis.com, web.push.apple.com, *.push.services.mozilla.com, *.notify.windows.com
export function parseSubscription(raw: unknown): { endpoint: string; p256dh: string; auth: string } | null;

// push-subscribe.server.ts
export const getPushSetup: ServerFn<{ surface: "portal" | "admin" }, {
  publicKey: string | null; readOnly: boolean; myDevices: { id: string; label: string; createdAt: string }[];
}>;
export const savePushSubscription: ServerFn<{ subscription: unknown; label: string }, { ok: true }>;
export const removePushSubscription: ServerFn<{ endpoint: string }, { ok: true }>;
```

- [ ] **Step 1: Write the failing tests** (`push-setup.test.ts`):
  - iPhone Safari UA, not standalone → `"ios-safari"`; with `CriOS` → `"ios-chrome"`; with `FxiOS`, `EdgiOS` or `GSA/` → `"ios-other"`.
  - **iPad / desktop-mode:** `Macintosh` UA with `maxTouchPoints: 5`, not standalone → `"ios-safari"`; `Macintosh` with `maxTouchPoints: 0` and `supportsPush` → `"turn-on"`.
  - iPhone standalone + `supportsPush` → `"turn-on"`; any + `permission: "denied"` → `"blocked"`; Android Chrome + `supportsPush` → `"turn-on"`; `supportsPush: false` and not iOS → `"unsupported"`.
  - `deviceLabel`: iPhone+CriOS → `"iPhone · Chrome"`; Android Chrome → `"Android · Chrome"`; Windows Edge → `"Windows · Edge"`; Mac Safari touch → `"iPad · Safari"`.
  - `parseSubscription` rejects a non-push host (`https://example.com/x`), `http:` endpoints, and missing keys; accepts an `fcm.googleapis.com` one.
- [ ] **Step 2:** Run → FAIL. **Step 3:** Implement (copy the trial's wording logic from `src/routes/push-test.tsx` and its host list from `src/lib/push-test/push-test.server.ts` on the `staging` branch: `git show origin/staging:<path>`).
- [ ] **Step 4:** Server functions: all require a portal session (`requirePortalMember` / `requireMemberSession` per surface, as `src/lib/notifications/portal.server.ts` does). `readOnly = surface === "admin" || isImpersonating`; `savePushSubscription` and `removePushSubscription` **refuse when impersonating** ("Phone notifications can only be turned on by the member."). Save upserts on `endpoint` with `user_id = session user`, `site = currentPushSite()` (refuse if null), label truncated to 40 chars, through the session client (RLS). `myDevices` lists the user's rows for this site.
- [ ] **Step 5:** Tests PASS; `npx tsc --noEmit`. Commit `feat(push): subscribe and unsubscribe a device; setup-guide logic`.

### Task 4: Home Screen app files

**Files:**
- Create: `public/portal-app/manifest.webmanifest`, `public/portal-app/icon-192.png`, `public/portal-app/icon-512.png`, `public/portal-app/apple-touch-icon.png` (180×180)
- Create: `public/portal-sw.js`
- Create: `scripts/render-portal-icons.mjs`
- Modify: `src/routes/portal._sections.tsx` (`head` links/meta)

- [ ] **Step 1:** `scripts/render-portal-icons.mjs`: renders `src/assets/logo.svg` centered on `#000000` at 180/192/512 px with playwright-core + system Chrome (see memory "Member guide rebuild"). Run it; open the PNGs and check the logo is centered and not clipped.
- [ ] **Step 2:** Manifest: `name "ISC Brewers Guild"`, `short_name "ISC Guild"`, `id "/portal"`, `start_url "/portal"`, `scope "/portal"`, `display "standalone"`, black background/theme, the two icons.
- [ ] **Step 3:** `public/portal-sw.js`: `push` → `showNotification(title, { body, icon: "/portal-app/icon-192.png", data: { url } })`; `notificationclick` → focus an open `/portal` window if any, else `openWindow(url)`. **No `fetch` listener.** Registered with scope `/portal`.
- [ ] **Step 4:** Portal layout `head`: `{ rel: "manifest", href: "/portal-app/manifest.webmanifest" }`, `{ rel: "apple-touch-icon", href: "/portal-app/apple-touch-icon.png" }`, meta `apple-mobile-web-app-title: "ISC Guild"`. Also on `/signin` (so the Home Screen app's first screen, which may be sign-in, keeps the app identity) — **only** when the `next` parameter starts with `/portal`.
- [ ] **Step 5:** `npm run build`; curl after a local `npm run dev`: manifest and sw return 200. Commit `feat(push): Home Screen app manifest, icons and service worker`.

### Task 5: Portal card and banner

**Files:**
- Create: `src/components/portal/PhoneNotificationsCard.tsx`, `src/components/portal/PhoneNotificationsBanner.tsx`, `src/components/portal/ShareIcon.tsx`
- Modify: `src/components/portal/NotificationsView.tsx` (card at the top), `src/routes/admin.notifications.tsx` (passes surface "admin"), `src/routes/portal._sections.tsx` (`banner` slot renders both banners)

**Interfaces — Consumes:** `pushSetupKind`, `deviceLabel`, `getPushSetup`, `savePushSubscription`, `removePushSubscription` (Task 3).

- [ ] **Step 1:** Card states by `pushSetupKind`, **using the trial's tested wording verbatim** (Safari and Chrome steps, the Share-button picture from `ShareIcon`, "Don't see it?" lines), with the final step: "Open **ISC Guild** from your Home Screen and sign in with the **code** from the sign-in email." `"ios-other"`: "Open this page in **Safari** or **Chrome** to add it to your Home Screen." `"turn-on"`: **Turn on notifications** → `Notification.requestPermission()`, register `/portal-sw.js` (scope `/portal`), `pushManager.subscribe({ userVisibleOnly: true, applicationServerKey })`, `savePushSubscription`. Subscribed: "Notifications are on for this device." + **Turn off on this device** (unsubscribe + `removePushSubscription`), and "On for N of your devices" when N > 1. `readOnly`: the card shows the member's device count and "Only the member can turn this on." with no buttons.
- [ ] **Step 2:** Banner: "Get Guild alerts on your phone →" linking to `/portal/notifications`; hidden when this device is subscribed, when `readOnly`, or after **Dismiss** (`localStorage["iscbg-push-banner-dismissed"] = "1"`). Renders only after mount (no server-render flash).
- [ ] **Step 3:** `npm run build`; on staging later (Task 12) check it renders. Commit `feat(push): portal card and banner for phone notifications`.

### Task 6: Broadcast message rules (send-as, push text, Draft audience, push reach)

**Files:**
- Modify: `src/lib/guild/broadcast-core.ts`, `src/lib/guild/broadcast-core.test.ts`, `src/lib/guild/broadcast-audience.ts`, `src/lib/guild/broadcast-audience.test.ts`

**Interfaces — Produces:**
```ts
// broadcast-audience.ts
export type BroadcastAudience = /* existing */ | { type: "draft" };   // members with status 'draft'
export function teamUserIds(matched: AudienceMember[], userRows: AudienceUserRow[]): string[]; // every role, unique
// audienceLabel(...) for { type: "draft" } → "Members with a Draft profile"

// broadcast-core.ts
export type SendAs = "email" | "push" | "both";
export const PUSH_TITLE_MAX = 50, PUSH_BODY_MAX = 150, DEFAULT_PUSH_TITLE = "ISC Brewers Guild";
export function validatePush(input: { sendAs: unknown; pushTitle: unknown; pushBody: unknown }):
  { sendAs: SendAs; pushTitle: string; pushBody: string };
export function pushOnlyAnnouncement(pushTitle: string, pushBody: string): { subject: string; bodyHtml: string };
export type BroadcastAudiencePreview = { memberCount: number; peopleCount: number; unsubscribedCount: number;
  pushPeopleCount: number; pushMemberCount: number };
```
`BroadcastDraft`/`BroadcastDraftRow`, `BroadcastSendRequest` and `BroadcastInsertRow` gain `sendAs`/`send_as`, `pushTitle`/`push_title`, `pushBody`/`push_body`. `BroadcastStore` gains `pushReach(userIds: string[], site: PushSite): Promise<{ userIds: Set<string> }>` (users with ≥1 device on this site).

- [ ] **Step 1: Write the failing tests:**
  - `parseAudience({ type: "draft" })` → `{ type: "draft" }`; `matchMembers` with draft audience returns only `status === "draft"` members; `audienceToColumns`/`columnsToAudience` round-trip it.
  - `teamUserIds` (Review Focus 1): owner, co_owner, editor, media_events all included; a user on two matched members appears once; members not matched contribute nobody.
  - `validatePush` (Review Focus 5): `sendAs: "email"` ignores push fields; `"push"` with blank body → throws "Write the push message."; title blank → `DEFAULT_PUSH_TITLE`; a body of 150 emoji (`"🍺".repeat(150)`) passes and 151 throws "Keep the push message to 150 characters."; a 51-character title throws "Keep the push title to 50 characters."; `"sms"` → throws "Choose how to send it.".
  - `pushOnlyAnnouncement("Meeting", "Thursday 6pm <b>")` → `{ subject: "Meeting", bodyHtml: "<p>Thursday 6pm &lt;b&gt;</p>" }`.
  - `previewBroadcastAudienceCore` returns `pushPeopleCount`/`pushMemberCount` from `pushReach` over `teamUserIds` (fake store: 2 businesses, 3 team people, 1 with a device → `{ pushPeopleCount: 1, pushMemberCount: 1 }`). Email unsubscribes do **not** reduce push reach (owner option A).
  - Existing broadcast tests still pass unchanged.
- [ ] **Step 2:** Run → FAIL. **Step 3:** Implement; draft saving stores the new fields; character counts use `[...s].length`.
- [ ] **Step 4:** `npx vitest run src/lib/guild` PASS. Commit `feat(broadcast): send as email/push/both, push text rules, Draft audience`.

### Task 7: Sending — now, test, scheduled, canceled (with the cron)

**Files:**
- Modify: `src/lib/guild/broadcast-core.ts`, `src/lib/guild/broadcast-core.test.ts`, `src/lib/guild/broadcast.server.ts`
- Create: `src/lib/guild/broadcast-schedule.ts`, `src/lib/guild/broadcast-schedule.test.ts`, `src/lib/guild/broadcast-cron.server.ts`
- Modify: `src/server.ts` (the `*/15` branch)

**Interfaces — Consumes:** `sendPushToUsers`, `openPushDeliver`, `currentPushSite` (Task 2); `validatePush`, `teamUserIds`, `pushOnlyAnnouncement` (Task 6).
**Produces:**
```ts
// broadcast-core.ts
export async function runBroadcastBatch(store: BroadcastStore, mailer: BroadcastMailer, row: BroadcastJobRow, replyTo: string):
  Promise<BroadcastContinueResult>; // the body of today's continueBroadcastCore, extracted unchanged
export async function startBroadcastCore(gate, input: BroadcastSendRequest-like & { scheduledFor?: unknown }, deps: {
  openMailer: () => Promise<BroadcastMailer>; openPush: () => Promise<PushDeliver | null>; pushStore: PushStore; site: PushSite | null;
}): Promise<BroadcastStartResult & { scheduled: boolean; push: PushResult | null }>;
export async function cancelScheduledBroadcastCore(gate, input: { id: unknown }): Promise<{ ok: true }>;
// sendBroadcastTestCore: when sendAs includes push, also sendPushToUsers(store, deliver, site, [actor.userId], message)
// BroadcastStore gains:
//   claimScheduled(site: PushSite, nowIso: string): Promise<BroadcastJobRow[]>; // status scheduled→sending where due; only rows this call changed
//   cronSending(site: PushSite): Promise<BroadcastJobRow[]>;                    // status 'sending' and sent_by_cron
//   setResolved(id: string, patch: { pending_recipients; total_recipients; audience_member_ids: string[]; sent_at: string }): Promise<void>;
//   setPushCounts(id: string, sent: number, failed: number): Promise<void>;
//   cancelScheduled(id: string): Promise<boolean>;                               // only while still 'scheduled'
// broadcast-schedule.ts
export function parseScheduledFor(value: unknown, now: Date): string | null; // null = send now
export async function runScheduledBroadcasts(deps: { store: BroadcastStore; mailer: BroadcastMailer | null;
  deliver: PushDeliver | null; pushStore: PushStore; site: PushSite | null; now: Date; maxBatches: number }): Promise<void>;
// broadcast-cron.server.ts
export async function sendScheduledBroadcasts(): Promise<void>; // wires real deps; maxBatches 20
```

**Send rules (decisions):**
- Every new row records `site` (refuse to send when `site` is null: "Sending isn't set up on this site.").
- **Now:** resolve audience; write `audience_member_ids`; if push included, `sendPushToUsers(teamUserIds)` once at start with `{ title: pushTitle, body: pushBody, url: "/portal/notifications" }`, store counts; if email included, today's browser-driven batches continue as before; push-only rows go straight to `status: "sent"` with `recipient_count = 0`. Push-only rows store `subject`/`body_html` from `pushOnlyAnnouncement`.
- **Scheduled:** `parseScheduledFor` accepts an ISO time at least 2 minutes and at most 60 days ahead ("Pick a time at least a few minutes from now." / "Pick a time within the next 60 days."). Insert `status: "scheduled"`, `sent_by_cron: true`, no recipients; the draft is cleared as today.
- **Cron:** `claimScheduled` (conditional update `status = 'scheduled' and site = $site and scheduled_for <= now`, returning changed rows) → resolve audience **then** (a member who published meanwhile drops out of a Draft nudge) → `setResolved` (sent_at = now) → push → email batches with `runBroadcastBatch` up to `maxBatches`; leftover rows are continued next run via `cronSending(site)`. Reply-to is the sender's email (`store.emailsFor([sent_by_user_id])`). The cron mailer's `siteUrl` is the site's own origin from `siteRole(env.SITE_ORIGIN)`.
- Audit entries as today, plus `{ action: "update", details: { canceled: true, subject } }` for a cancel and the push counts in the finished entry.

- [ ] **Step 1: Write the failing tests:**
  - `runBroadcastBatch` extraction: the existing `continueBroadcastCore` tests pass unchanged against the refactor (run them first after extracting; they are the proof of no behavior change).
  - Start now, `sendAs: "both"`: push sent once to `teamUserIds` (editor included, email-unsubscribed user included), row has `site`, `audience_member_ids`, `push_sent`; emails go only to owner-level non-unsubscribed people as before.
  - Start now, `sendAs: "push"`: no mailer opened; row `status: "sent"`, subject/body from `pushOnlyAnnouncement`.
  - Push keys missing with push chosen → refused before any row is written ("Phone notifications aren't set up on this site.").
  - `parseScheduledFor`: past → throws; 1 minute ahead → throws; 61 days → throws; empty/null → null.
  - Scheduled start → one row `status: "scheduled"`, nothing sent, no push.
  - `runScheduledBroadcasts` (Review Focus 3): fake store whose `claimScheduled` returns a row only to the first caller → two concurrent runs send exactly once; rows with `site: "live"` are never claimed by a `"staging"` run (the fake asserts the site argument); `site: null` → no store calls.
  - A Draft-audience scheduled row: a member who published between scheduling and the run is not a recipient.
  - `cancelScheduledBroadcastCore`: scheduled → canceled; already sending → throws "It has already started sending."
  - Test send with push: delivers only to the actor's devices.
- [ ] **Step 2:** Run → FAIL. **Step 3:** Implement; wire `sendScheduledBroadcasts()` into the `*/15` branch of `src/server.ts` as its own `ctx.waitUntil(...)` (independent of the calendar chain).
- [ ] **Step 4:** `npx vitest run src/lib/guild src/lib/push` PASS; `npm test` all PASS. Commit `feat(broadcast): push now/test/scheduled sends; cron sends scheduled broadcasts per site`.

### Task 8: Broadcast screen and "Who's reachable"

**Files:**
- Modify: `src/components/guild/BroadcastScreen.tsx`, `src/components/guild/broadcast-screen-helpers.ts` (+ test), `src/lib/guild/broadcast.server.ts`, `src/lib/guild/broadcast-core.ts` (+ test)
- Create: `src/components/guild/ReachabilityPanel.tsx`

**Interfaces — Produces:**
```ts
export type Reachability = {
  totals: { emailPeople: number; unsubscribed: number; pushPeople: number; pushMembers: number };
  members: { memberId: string; name: string; people: { userId: string; email: string | null; role: string;
    unsubscribedAt: string | null; pushDevices: number }[] }[];
};
export async function loadReachabilityCore(gate: BroadcastGate, site: PushSite | null): Promise<Reachability>;
export const getReachability: ServerFn<void, Reachability>; // super admin, like getBroadcastPage
// BroadcastStore gains: unsubscribeDates(): Promise<Map<string, string>>; pushDeviceCounts(site: PushSite): Promise<Map<string, number>>;
// BroadcastRecentView gains: sendAs, pushSent, pushFailed, scheduledFor: string | null; status may be "scheduled" | "canceled".
```

- [ ] **Step 1: Write the failing tests:** `loadReachabilityCore` over a fake store (active members only; `emailPeople` counts owner-level people with an email and not unsubscribed, deduped like `buildRecipients`; `unsubscribed` counts people on active teams in `broadcast_unsubscribes`; `pushPeople`/`pushMembers` from device counts on this site; people sorted owner, co_owner, editor, media_events). Helper tests for the history labels: "Scheduled for Thu, Dec 11, 8:00 AM" (Pacific), "Canceled", "Push: 6 sent · 1 failed".
- [ ] **Step 2:** Run → FAIL. **Step 3:** Implement the core and the screen:
  - **Send as** radio (Email · Push · Email and push), saved in the draft.
  - **Push** fields when push is included: Title (placeholder `DEFAULT_PUSH_TITLE`, counter /50) and Message (counter /150). With "Email and push", the push message starts as the subject until the owner edits it.
  - Email subject/body/attachments hidden for push-only.
  - Audience picker gains "Members with a Draft profile".
  - The audience preview line: "Email: N people at M businesses · Push: P people at Q businesses (of M)" (omit the part not being sent).
  - **When:** Send now / Send at [date] [time] (labelled "Pacific time"); the button reads **Schedule** when a time is set.
  - Recent broadcasts show Scheduled (with **Cancel**) and Canceled rows and push counts.
  - **Who's reachable** panel (collapsed by default, beside the audience picker): the totals line ("Email: 41 people · Unsubscribed: 0 · Phone notifications: 6 people at 4 businesses") and, expanded, each business's people with role, "Unsubscribed from emails on Dec 3" when set, and "Phone notifications: 2 devices" when > 0. Read-only.
- [ ] **Step 4:** Tests PASS; `npm run build`. Commit `feat(broadcast): send-as, push fields, scheduling and Who's reachable on the screen`.

### Task 9: Announcements in the portal (the bell)

**Files:**
- Create: `src/lib/notifications/announcements.ts`, `src/lib/notifications/announcements.test.ts`, `src/lib/notifications/announcements.server.ts`
- Modify: `src/lib/notifications/portal-view.ts` (+ test), `src/lib/notifications/portal.server.ts`, `src/lib/portal/portal-shell.server.ts`, `src/components/portal/NotificationsView.tsx`, `src/components/admin/AdminShell.tsx`, `src/routes/portal._sections.tsx`, `vite.config.ts` (allowlist)
- Create: `src/components/portal/BellLink.tsx`

**Interfaces — Produces:**
```ts
// announcements.ts (pure)
export type AnnouncementRow = { id: string; site: string | null; status: string; sent_at: string;
  audience_member_ids: string[] | null; subject: string; body_html: string; attachments: BroadcastAttachment[] };
export function visibleAnnouncements(rows: AnnouncementRow[], v: { site: PushSite; memberId: string; joinedAt: string }): AnnouncementRow[];
export type Announcement = { id: string; sentAt: string; title: string; bodyHtml: string; attachments: { filename: string; url: string }[]; read: boolean };
// announcements.server.ts
export async function loadAnnouncements(memberId: string, userId: string, site: PushSite | null, limit: number): Promise<Announcement[]>; // service role, after the caller checked the session
export async function countUnreadAnnouncements(memberId: string, userId: string, site: PushSite | null): Promise<number>;
export const listAnnouncements: ServerFn<{ surface: "portal" | "admin" }, Announcement[]>;
export const markAnnouncementRead: ServerFn<{ id: string }, { ok: true }>; // no-op when impersonating
// portal-view.ts
export type NotificationSummary = { openProblems: number; unreadMessages: number; unreadAnnouncements: number; bannerText: string | null };
// notificationCount now sums all three.
// AdminShell gains prop: topBarExtra?: ReactNode
```

- [ ] **Step 1: Write the failing tests** (`visibleAnnouncements`, Review Focus 4): shown only when `site` equals the viewer's site (null-site rows never), `status` is `sending` or `sent` (not scheduled/canceled/failed), `audience_member_ids` includes the member, and `sent_at >= joinedAt`; newest first. `notificationCount({ openProblems: 1, unreadMessages: 2, unreadAnnouncements: 3 })` → 6. `summarizeNotifications` keeps returning `unreadAnnouncements: 0` (the shell fills it).
- [ ] **Step 2:** Run → FAIL. **Step 3:** Implement:
  - `joinedAt` = the viewer's `member_users.created_at` for that member. A user no longer on the team has no row → nothing shown.
  - Attachments: short-lived signed URLs from the private `broadcast-attachments` bucket (same signing as `signAttachmentUrl`), made at view time.
  - `body_html` is the broadcast's own sanitized HTML (the editor already restricts it); render it as the email does.
  - NotificationsView: a **From the Guild** list under the card, newest first, unread in bold; opening one (expand) calls `markAnnouncementRead`. On `surface: "admin"` it lists without marking read.
  - Shell: `getPortalShell` fills `unreadAnnouncements`; the sidebar badge uses the new sum; `topBarExtra={<BellLink count={...} to="/portal/notifications" />}` (bell icon, `aria-label="Notifications, N unread"`, count hidden at 0).
- [ ] **Step 4:** Tests PASS; `npm test`; `npm run build`. Commit `feat(portal): Guild announcements in Notifications, with a bell`.

### Task 10: Privacy Policy, effective date, unsubscribe page

**Files:** `src/components/site/PrivacyPolicy.tsx`, `src/lib/site/legal.ts`, `src/routes/unsubscribe.$token.tsx`, their tests (`LegalPage.test.ts` etc.)

Exact copy (US English):
- **What we collect**, new bullet: "If you turn on phone notifications in the Member Portal, your phone's browser gives us a push address so we can send you Guild notifications, and we note the device type (for example, "iPhone · Chrome") so you can tell your devices apart."
- **Who we share it with**, new item: "**Apple, Google or Mozilla**, depending on your phone and browser, deliver phone notifications. They receive each notification's text so they can show it on your device."
- **Your email choices** → retitle **Your email and notification choices**, add: "Unsubscribing stops Guild announcement emails only. Phone notifications have their own switch: turn them off in the Member Portal under Notifications, or in your phone's settings."
- **How long we keep it**, add: "We delete a device's push address when you turn its notifications off, or when the delivery service tells us it no longer works."
- Unsubscribe confirmation page, add: "This stops Guild announcement emails. Phone notifications have their own switch in your portal."
- `effectiveDate`: the live ship date (set in Task 12, Step 5).

- [ ] **Step 1:** Failing tests: the privacy page contains the four sentences; the live version still has no "Beer Trail Pass" (existing assertion); unsubscribe page contains its sentence.
- [ ] **Step 2–4:** Run FAIL → edit → PASS. Commit `docs(privacy): phone notifications`. (Staging's policy keeps its Beer Trail text; the merge into staging resolves to both — check in Task 12.)

### Task 11: Member Guide

**Files:** `docs/member-guide/member-profile-guide.html`, `docs/member-guide/screens/*`, the three PDFs in `docs/member-guide/` and `public/`

- [ ] **Step 1:** Add a section **Get Guild alerts on your phone** to the guide: why (meeting reminders and nudges), the iPhone Safari steps, the iPhone Chrome steps (same wording as the card), Android/computer (one tap), turning off, and "Signing in on the Home Screen app: use the code from the sign-in email." Screenshots from staging (after Task 12, Step 2) of the card on an iPhone-sized viewport for Safari and Chrome UAs, using a Sample member (memory "Guide screenshots generic").
- [ ] **Step 2:** `npm run build:guides`; check page counts went up only by this section's pages and the text is present (pymupdf).
- [ ] **Step 3:** Commit `docs(member-guide): phone notifications`.

### Task 12: Staging, owner test, live

- [ ] **Step 1:** Merge `push-notifications` into `staging` (conflicts: keep staging's Beer Trail parts plus this branch's additions; PDFs `--ours` then rebuild from staging's HTML). On staging only, remove the trial: `src/routes/push-test.tsx`, `src/lib/push-test/`, `public/push-test*`, the `/push-test` lines in `src/lib/site/age-gate.ts` and `vite.config.ts`. `npm test`, `npm run build`, push staging.
- [ ] **Step 2:** Verify staging by behavior: `/push-test` is 404; `/portal-app/manifest.webmanifest` and `/portal-sw.js` are 200; signed in as a Sample member (browser automation): the card shows; a desktop-Chrome subscription saves; a **push-only test send** from Broadcast reaches only the owner's own devices.
- [ ] **Step 3: Owner test on staging** (plain steps for the owner): add the portal to the Home Screen, sign in with the code, turn on notifications, send a test from Broadcast, schedule one 20 minutes out to **Sample** members only and see it arrive, cancel another, check the bell and Who's reachable.
- [ ] **Step 4:** Generate the **live** VAPID pair and upload both to the live Worker without displaying them (Node `execSync` input). This must happen after the merged version is the one running on live (memory: Cloudflare refuses secret edits while an undeployed preview version is newest); if refused, do it right after Step 5 and before announcing. Confirm `SITE_ORIGIN` survived.
- [ ] **Step 5: Only on the owner's "go":** set the Privacy Policy effective date to that day on the branch; `npm test`; `npm run build`; `git push origin push-notifications:main`; merge `origin/main` back into `staging`.
- [ ] **Step 6:** Verify live by behavior: manifest/sw 200, `/privacy` has the new sentences and date, the owner subscribes on live and gets a push-only test. Then tear down the worktree (junction first) and delete the branch. Save the lessons learned (memory "Lessons-learned routine").
