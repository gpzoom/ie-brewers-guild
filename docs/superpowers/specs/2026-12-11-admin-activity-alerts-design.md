# Admin activity alerts (phone + Wallet pass) — design

Date: 2026-12-11. Status: waiting for the owner's approval.

## Intent

The owner wants to know, on their phone, when anything on the site needs a Guild admin's attention.
The real goal right now is to **test Wallet passes** as an alert channel (the site's own phone
notifications already exist), so for now the alerts go **only to the owner**.

## Goals

- One short, generic alert: "There's new activity on the Guild site that needs your attention."
  No names or details.
- At most **one alert per 15 minutes**, however much happens.
- Sent two ways so the owner can compare them:
  1. the site's existing phone notification (web push) to the owner's own phones;
  2. an update to the owner's Wallet pass (through their WalletPush account), which shows on the
     lock screen.
- Recipients kept in one place, so adding other Admins later is a small change.

## Non-goals

- No per-item details, no list of what happened (the Admin pages already show that).
- No alerts to other Admins yet, and no screen for picking who gets alerts.
- No email.

## Anti-goals

- Never alert members. Never send more than one alert per 15 minutes.
- Never send each alert twice (staging and live share one database).
- Never flood the owner at switch-on with everything that was already waiting.

## Approaches

1. **Quarter-hour check (chosen by the owner).** The existing every-15-minutes timer looks for
   anything new since its last run; if there is, it sends one alert. One small piece covers
   everything; the 15-minute limit is built in. Cost: up to 15 minutes' delay.
2. Alert at the moment each thing happens, then 15 minutes quiet. Faster first alert, but needs a
   hookup in every form and page that creates Admin work, and new features would need their own.
   Not chosen.

## Design

- **What counts as activity** (the things the Admin side menu counts), new since the last check:
  - new inquiries (`inquiries`);
  - new Help messages (`support_messages`);
  - new Member alerts (`member_notifications`, kind `problem`; the time zone alert counts only when new);
  - Marketplace listings newly waiting for approval (`marketplace_listings`, review_status `pending`;
    an edited listing goes back to pending, so "new" must cover that too, not just `created_at`);
  - new Join applications (`members.applied_via_join_at`);
  - Tap Card offers newly waiting for approval (`tap_card_member_offers`, draft_status `pending`).
- **Where it runs:** the `*/15` cron in `src/server.ts`, **live site only** (`siteRole` not staging).
  Activity made on staging still counts, since the database is shared.
- **Remembering the last check:** a small one-row table (new migration; needs the owner's
  go-ahead for `db push`). On the very first run it records "now" and sends nothing.
  The time moves forward only after a check succeeds, so nothing is skipped after a failure.
- **Phone notification:** reuse `src/lib/push` delivery to the owner's live `push_subscriptions`.
  Tapping it opens `/guild`.
- **Wallet pass:** WalletPush's REST API (owner's doc, 2026-12-11):
  `PUT https://<owner's WalletPush domain>/api/external/v1/passes/<PassTypeID>/<SerialNumber>/values/<PlaceholderName>`
  with header `Authorization: Bearer <API key>`, `Content-Type: application/json`, body `{"value": "<message>"}`.
  The API key is created in WalletPush business settings, attached to a template. The placeholder is a
  field on the pass template set up to show its change as a notification. Apple only shows a
  lock-screen message when the value *changes*, so the text includes the time
  ("New Guild site activity Dec 11, 3:45 PM", Pacific).
  Settings on the live Worker: `WALLETPUSH_API_KEY` (secret, never printed), plus the domain,
  PassTypeID, SerialNumber and placeholder name. Missing settings → skip the Wallet step and log it.
- **Recipients:** one constant/setting holding the owner's account only.
- **Failures:** each channel is independent; a failure is logged and never blocks the other channel
  or the rest of the cron.

## Left to the builder

Exact table/column names, how "newly pending" is detected for Marketplace and Tap Card offers,
and the exact WalletPush request once the docs are in hand.
