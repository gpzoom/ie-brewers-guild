# Marketplace approval — design (short)

**Date:** 2026-12-01 · **Owner request:** "In Guild > Marketplace I need a switch to approve/decline each item submitted. Declined items may need to be corrected before they go live."

## Intent

Today a Producer's listing shows to every other Producer the moment it's saved. The owner wants a Guild admin to look at each listing first. Declined listings come back to the Producer to fix (or delete); nothing shows to other Producers until approved.

## Decisions (owner)

- **Edits to an approved listing take it down** until a Guild admin approves it again (option B; the Scan Pass "approved version stays live" model was declined as more work than it's worth here).
- **On screen only, no emails** (option A): a "Waiting for approval" list on Guild → Marketplace plus a count on the Guild sidebar; the Producer sees "Waiting for approval" / "Declined" + the Guild's note on their own Marketplace screen.

## Calls I made (shown to the owner, not objected to)

- Renew, Close and reopening don't need approval (they don't change what the ad says). Only content changes do: kind, category, title, description, condition, price, per, negotiable, location, contact name/email/phone, photos.
- Listings that exist when this ships stay approved.
- A Guild admin's own save (incl. Edit as them) keeps the listing's current approval state; a Guild admin's new listing is approved at once.
- The decline note is optional (max 300 characters), as on Scan Pass offers. A declined Producer can edit-and-save (back to Waiting) or delete.
- "All listings" on Guild → Marketplace also shows each listing's approval state.
- Terms unchanged: they already let the Guild hide or remove listings, so the legal date doesn't move. The Member Guide's Producer Marketplace page changes ("It goes live as soon as you press Post listing… no Guild review" is no longer true).

## Approaches considered

1. **Approval columns on `marketplace_listings`, enforced by the existing guard trigger and the browse RLS policy** (chosen). One table, the database decides: a member can't approve themselves, any content change by a non-admin resets to pending, and other Producers can't read unapproved rows.
2. A separate review table / draft copy (Scan Pass model) — only needed for "approved version stays live", which the owner declined.
3. App-only enforcement (server functions) — weaker: RLS today lets Producers read open listings directly, so the gate must be in the policy.

## Design

**Database (one migration, needs owner's go for db push):**
- `marketplace_listings.review_status text not null` in (`pending`, `approved`, `declined`); existing rows backfilled `approved`; new rows default `pending`.
- `review_note text` (≤300), `reviewed_at timestamptz`.
- Guard trigger: on insert, `approved` if `is_guild_admin()` else `pending`, note/reviewed_at cleared. On update by a non-admin: review fields can't be changed by them; if any content column changed → `pending`, note cleared. Guild admins may set review fields.
- Browse policy "producers read open listings" also requires `review_status = 'approved'`. Owners' own-read policy unchanged (they see their pending/declined ones).

**Server:** listing type gains `reviewStatus`, `reviewNote`. Browse query filters approved. New `reviewListing({ id, approve, note })` (Guild admin only). Guild shell summary gains `marketplaceWaiting` (pending + open).

**Screens:**
- Guild → Marketplace: "Waiting for approval (N)" section first, each row View / Approve / Decline (Decline reveals "Note to the Producer (optional)" + Send decline / Cancel). All listings rows show the approval state.
- Guild sidebar: count badge on Marketplace when N > 0.
- Producer Marketplace (portal + /admin): My listings shows a "Waiting for approval" or "Declined" pill; a declined row shows "Guild note: …" and "Edit and save to send it back for approval." Save messages say when the listing waits for approval. Intro line mentions Guild approval.

**Ship:** branch `market-approval` off origin/main → staging for the owner to try → live (marketplace is already live; doesn't wait for Scan Pass). Member Guide (HTML + PDFs) updated before live.
