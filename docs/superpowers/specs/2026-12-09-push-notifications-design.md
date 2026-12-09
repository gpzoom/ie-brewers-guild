# Push notifications for members — design

Date: 2026-12-09. Owner decisions are marked **(owner)**; Claude's calls are marked *(Claude's call)*.

## Why

At the December Guild meeting, members said nobody reads email, and it shows: profiles stay in Draft and meetings
are missed. The Guild wants to reach members on their phones for **nudges** (finish your profile) and **event and
meeting reminders** **(owner)**. Text messages were considered and parked: they have a per-message cost and need
carrier registration. Web push is free and needs no app store **(owner chose push, 2026-12-09)**.

A throwaway trial (`/push-test` on staging, commits 19be453..c318542) proved it end to end: the owner got a push on
an iPhone after adding the page to the Home Screen from Chrome.

## Goals

- The owner can send a short push to members from the existing **Guild → Broadcast** screen, by itself or alongside
  the email **(owner: approach 1)**.
- The owner can schedule a send for later (for example, a meeting reminder on the morning of the meeting).
- The owner can target "members whose profile is still in Draft".
- Members turn on notifications from the Member Portal, with clear Home Screen steps on iPhone.
- Members who miss a push, or skip email, still find every Guild announcement in the portal.

## Non-goals

- **Automatic sends** (weekly Draft nudges, meeting reminders from a calendar). Later **(owner: "start with me
  sending them, automate later")**. Build so a later automatic sender can reuse the same "send a push to these
  users" function.
- A meetings calendar on the site.
- Text messages (SMS).
- Push to the public (Scan Pass holders, visitors). Members' portal teams only.
- Any third-party push service (OneSignal and the like) **(owner: approach 1, not 3)**.

## Anti-goals (would be failures even if it works)

- **A push reaching someone who didn't turn it on**, or a test send reaching real members (standing owner rule: no
  messages to members from testing).
- **The existing email broadcast breaking or changing behavior** for an email-only send.
- **Instructions members can't follow.** The trial showed the Share button must be described by where it is and
  shown as a picture.
- **The live site sending with staging's keys, or the reverse** (staging and live share one database).

## Constraints

- Stack: TanStack Start on Cloudflare Workers + Supabase. **Staging and live share one database.**
- Sending library: `@block65/webcrypto-web-push` (already a dependency from the trial; Workers-compatible; Apple
  accepts its encoding). Keys: `VAPID_PUBLIC_KEY` / `VAPID_PRIVATE_KEY` Worker secrets. Staging already has a pair.
  Live needs its own pair, uploaded without displaying it (use Node `execSync` input, never print, never tail
  unfiltered).
- iPhone: push only works from a Home Screen web app (iOS 16.4+). The Home Screen app has its **own sign-in**, separate
  from the browser. Email magic links open the browser, so the member signs in inside the app with the **code** from
  the sign-in email, which `/signin` already supports.
- New tables need a **database push, which needs the owner's go-ahead**.
- **Live without Scan Pass:** staging can't be merged into main until the Scan Pass "go". This ships to live from a
  branch off `origin/main`, then merges back into staging.
- The 15-minute cron (`*/15 * * * *`) is the only timer, so "send later" goes out within 15 minutes of the chosen
  time.
- Site text in US English. Member Guide HTML and PDFs updated before anything goes live. Privacy Policy updated, with
  a new effective date.

## Approaches considered

1. **Add push to the existing Broadcast screen — chosen (owner).** Same audience picker, same history, one place to
   write a message. Cost: it changes a working screen, so email sends need re-testing.
2. A separate Push screen. Isolated, but two places to send from and two histories, and messages written twice.
3. An outside push service. Less code, but a second dashboard, members' devices registered with another company, and
   the Draft audience would need syncing. Little gain once the site can already send pushes for free.

## The design

### Members: turning notifications on

- **Where:** a "Phone notifications" card in the portal's **Notifications** section, plus a dismissible banner on the
  portal home: "Get Guild alerts on your phone →" *(Claude's call)*. The banner hides once this device is subscribed
  or after it is dismissed (remembered on this device).
- **What the card does:** it detects the device and shows the right path, reusing the trial's tested wording and
  Share-button picture:
  - **Already in the Home Screen app, or on Android or a computer:** a **Turn on notifications** button.
  - **iPhone in Safari:** Home Screen steps for Safari ("the address bar at the very top of the screen (on some
    iPhones it's at the bottom)… Tap the Share button there", the picture, and "Don't see it? Tap the address bar or
    the … button first").
  - **iPhone in Chrome (`CriOS`):** Chrome steps ("Share button at the right end of the address bar"; "Don't see it?
    Tap the … button at the bottom right of the screen, then Share").
  - **Other iPhone browsers (FxiOS, EdgiOS, GSA):** "Open this page in Safari or Chrome."
  - Then: "Open **ISC Guild** from your Home Screen and sign in with the **code** from the sign-in email."
  - **iPad and iPhones in desktop mode** report as a Mac: treat "Macintosh + touch screen" (`maxTouchPoints > 1`) as
    an iPhone/iPad.
  - **Blocked:** explain how to re-allow in settings.
- **Home Screen app:** a real manifest (name "ISC Brewers Guild", short name "ISC Guild" *(Claude's call)*, start
  URL `/portal`, scope `/portal`, standalone, Guild icons rather than the Scan Pass ones). The service worker handles
  only `push` and `notificationclick`, **with no fetch handler**, so it can't change how pages load.
- **Turning off:** the card shows "Notifications are on for this device", with **Turn off on this device**. It also
  lists how many of the member's own devices are on *(Claude's call)*.
- **Who can subscribe:** any signed-in portal user on any role (owner, co-owner, editor, media/events)
  **(owner: "anyone on the team who turned them on")**. A subscription belongs to the **person (user)**, not the
  business, so a person on two businesses' teams gets a Guild push once.
- **Not for impersonation:** while the Guild is using "Edit as them", the card is read-only. An admin must never
  subscribe their own phone as the member.

### The owner: sending

All on **Guild → Broadcast**:

- **Send as:** Email · Push · Email and push.
- **Push fields** (shown when Push is chosen): **Title** (default "ISC Brewers Guild", max ~50 characters) and
  **Message** (max ~150 characters, with a counter) *(Claude's call: a phone shows about two lines)*. Tapping opens
  the member's portal **Notifications** section, where the full announcement is *(Claude's call)*.
- **Email and push:** the push is still its own short text; the email keeps its subject and body. The push can be
  pre-filled from the subject *(Claude's call)*.
- **New audience:** "Members whose profile is still in Draft" (member status `draft`), next to All / type-category /
  pick members.
- **Before sending, the count:** "Email: N people at M businesses · Push: P people at Q businesses (of M)". This shows
  how many members push alone would miss.
- **Send later:** "Send now" or "Send at [date, time]" (Pacific time). A scheduled send shows in the history as
  **Scheduled**, with **Cancel** until it goes. The 15-minute cron sends it (both email and push), so it goes out
  within 15 minutes of the chosen time. The audience is resolved **when it sends**, so a member who published in the
  meantime drops out of a Draft nudge.
- **Test send:** the existing "send a test" also sends the push to the owner's own subscribed devices only.
- **History:** the existing sent list shows the push text, the push count (sent / failed), and Scheduled / Canceled.

- **Email unsubscribes cover email only (owner, 2026-12-09: option A).** Someone in `broadcast_unsubscribes` still
  gets pushes on devices they turned on, and still sees announcements in the bell. The unsubscribe page and Privacy
  Policy say so ("This stops Guild announcement emails. Phone notifications have their own switch in your portal.").
  (Checked 2026-12-09: no one has unsubscribed yet.)
- **The owner can see who's reachable (owner request).** On **Guild → Broadcast**, a "Who's reachable" panel lists
  each business's team: who **unsubscribed from emails** (and when), and who has **phone notifications on** (how many
  devices). A total line reads, for example, "Email: 41 people · Unsubscribed: 0 · Phone notifications: 6 people at
  4 businesses" *(Claude's call on placement: it sits next to the audience picker it explains)*. It's read-only; the
  owner can't re-subscribe anyone.

### Members: the announcements list (the "bell")

- **Every Guild announcement** (email, push or both) appears in the portal's **Notifications** section as a message:
  title, text, date and any attachments *(owner agreed: every announcement goes in the bell)*. It goes to all portal
  users of the targeted businesses, including those without push.
- **Bell:** a bell icon in the portal header with the unread count, opening Notifications *(Claude's call: the
  portal's menu already shows a count; the bell makes it visible on phones)*. Unread is per user.
- A member sees only the announcements sent to their business, from the date they joined that business's team
  onward *(Claude's call)*.
- **Only announcements sent after launch** appear; past email broadcasts are not back-filled *(Claude's call: old
  sends include test-era ones, and their attachments sit in a private bucket)*.
- **Each site shows only its own announcements:** every broadcast records the site it was sent from, and the bell on
  live shows only live-sent ones (staging likewise) *(Claude's call: otherwise a staging test would appear unread in
  every real member's bell, breaking the "no messages to members from testing" rule)*.
- **One count:** the Notifications section keeps today's alerts and gains a "From the Guild" list. The bell's number
  is today's unread count plus unread Guild announcements for this person. Opening an announcement marks it read for
  that person only *(Claude's call)*.

### Sending mechanics

- **One function** sends a push to a list of user ids. It reads those users' subscriptions **for this site only**,
  sends to each, deletes subscriptions the push service reports as gone (404/410), and returns sent/failed counts.
  The future automatic sender reuses it.
- **Staging vs live:** each subscription records which site created it (staging or live). A Worker sends only to its
  own site's subscriptions, because staging's keys can't send to live subscriptions and vice versa.
- **Staging safety:** a broadcast started on **staging** sends pushes only to staging subscriptions. Real members'
  phones are subscribed on live, so they are unreachable from staging. Email from staging keeps today's behavior
  (unchanged; out of scope).
- **Scheduled sends belong to one site:** a scheduled broadcast records its site, and each Worker's cron claims only
  its own rows (both Workers run the same cron against one database).
- **Batching:** email keeps its browser-driven batches for "send now". Push for "send now" can go in the same flow.
  Scheduled sends run from the cron. The builder decides batch sizes within Worker limits.

### Data (new; database push needs the owner's go-ahead)

- **Push subscriptions:** user, site (staging/live), endpoint (unique), keys, device label (from the user agent, e.g.
  "iPhone · Chrome"), created, last used. Users can only see and delete their own; sending uses the service role.
- **Broadcast additions:** send-as (email/push/both), push title, push message, scheduled-for (nullable), status
  gains `scheduled` and `canceled`, and push sent/failed counts.
- **Announcement read state** per user, for the unread count.
- **Draft audience:** the audience type check gains `draft`.

### Privacy Policy and Member Guide

- **Privacy Policy** (both sites): what's stored for a device to receive notifications (a push address from the
  device's browser maker, and the device type), that Apple, Google or Mozilla deliver the message, and how to turn
  it off (in the portal, or in phone settings). New effective date. Note that live and staging policy texts differ
  (live has no Beer Trail).
- **Member Guide:** a new page, "Get Guild alerts on your phone", with the iPhone Safari, iPhone Chrome and Android
  steps and screenshots. Rebuild all three PDFs from the live HTML.

### Clean-up

Remove the trial: `src/routes/push-test.tsx`, `src/lib/push-test/`, `public/push-test*`, and the `/push-test`
entries in `src/lib/site/age-gate.ts` and the `vite.config.ts` allowlist. Keep the library. Keep staging's VAPID keys
(reused).

## Left to the builder

Table and column names; batch sizes; how the bell's count is fetched; exact card layout (follow the portal's
patterns); how the device label is worded; how the cron picks up scheduled sends without double-sending (a status
claim like the existing `sending` stale check).
