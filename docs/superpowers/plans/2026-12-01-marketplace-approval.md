# Marketplace Approval Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Every Producer marketplace listing waits for a Guild admin's Approve before other Producers see it; Decline (with an optional note) sends it back to be fixed.

**Architecture:** Three columns on `marketplace_listings`, enforced in the existing guard trigger and the browse RLS policy. A Guild-admin server function sets the review; Guild → Marketplace gets a Waiting list and the sidebar a count; the Producer's My listings shows the state and note.

**Tech Stack:** Supabase Postgres (pgTAP via `npm run test:db`), TanStack Start server functions, React, Vitest.

**Spec:** `docs/superpowers/specs/2026-12-01-marketplace-approval-design.md`

## Global Constraints

- Work in worktree `../iebg-market-approval`, branch `market-approval` off origin/main. Never push to `main` without the owner's word; `supabase db push` only after the owner's go.
- US English. No emails of any kind from this feature.
- Review states exactly: `pending`, `approved`, `declined`. Labels: "Waiting for approval", "Approved", "Declined".
- Content columns (a change by a non-admin resets to `pending`): `kind, category_id, title, description, condition, price_cents, price_unit, negotiable, location_text, contact_name, contact_email, contact_phone, photo_paths`. `status`, `posted_at`, `expires_at` are not content.
- Decline note: optional, trimmed, max 300 characters; cleared on approve and on any reset to pending.
- Commits: `git commit -F <file>`, message ending `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.

## Review Focus

1. A Producer setting `review_status = 'approved'` on their own listing directly through the API — must be ignored (pgTAP, Task 1).
2. Renew / Close on a pending or declined listing — must keep that state, not approve or reset it (pgTAP, Task 1).
3. A category deleted by a Guild admin (on delete set null) — must not knock approved listings back to pending (pgTAP, Task 1: the admin path keeps state).
4. The /admin (Edit as them) Browse tab, whose viewer is a Guild admin who can read every row — Browse must still show approved only (server filter, Task 3).
5. Two admins reviewing the same listing, or the Producer editing while it's being reviewed — last write wins is acceptable; the Producer's edit after a decline must land as pending (pgTAP, Task 1).

---

### Task 1: Database — approval columns, trigger, browse policy

**Files:**
- Create: `supabase/migrations/20261203100000_marketplace_approval.sql`
- Create: `supabase/tests/marketplace_approval.test.sql`
- Modify: `supabase/tests/marketplace.test.sql` (setup: m2's open listing `f6..01` inserted with `review_status 'approved'`)

**Interfaces:**
- Produces: columns `review_status text not null` (check in the three states; existing rows `approved`; default `pending`), `review_note text` (check null or length ≤ 300), `reviewed_at timestamptz`.

- [ ] **Step 1: Write `marketplace_approval.test.sql`** in the same shape as `marketplace.test.sql` (fixtures, `_tap`, rollback). Assertions:
  - Producer f0..01 posts for m1 → `review_status = 'pending'`; Producer f0..05 (owner of m2) can't read it.
  - Admin f0..04 posts for m1 → `approved`.
  - Producer f0..01 `update ... set review_status = 'approved', review_note = 'x'` on its own pending listing → still `pending`, note null.
  - Admin sets it `approved` → f0..05 now reads it.
  - Producer changes the title → `pending`; f0..05 can't read it.
  - Admin declines with note 'Fix the price' → `declined`, note kept; Producer renews it (`posted_at = now()`) → still `declined`, note kept; Producer closes it → still `declined`.
  - Producer edits the description of the declined listing → `pending`, note null.
  - Admin approves, then admin edits its title → stays `approved`.
  - Admin deletes the listing's category → stays `approved`.
  - Superuser (no JWT) insert with `review_status 'approved'` keeps `approved` (server-side/service path is trusted).
- [ ] **Step 2: Run** `npm run test:db -- supabase/tests/marketplace_approval.test.sql` — Expected: fails (column `review_status` doesn't exist).
- [ ] **Step 3: Write the migration.** `add column review_status ... default 'approved'` then `alter column review_status set default 'pending'`; the two other columns. Replace `marketplace_listings_guard()` keeping all current behavior, adding: let `v_trusted := auth.uid() is null or public.is_guild_admin()`. INSERT: if not trusted → `pending`, note/reviewed_at null; if trusted and the caller is a Guild admin with `review_status` left at default → `approved`. (Simplest correct rule: insert by a Guild admin → `approved`; by a non-admin user → `pending`; with no user → as given.) UPDATE: if not trusted → copy the three review fields from `old`, then if any content column `is distinct from` old → `pending`, note null, reviewed_at null. Drop and recreate the policy "marketplace_listings: producers read open listings" with `and review_status = 'approved'` added.
- [ ] **Step 4: Update `marketplace.test.sql` setup** so `f6..01` is inserted with `review_status = 'approved'`.
- [ ] **Step 5: Run** `npm run test:db -- supabase/tests/marketplace_approval.test.sql supabase/tests/marketplace.test.sql` — Expected: all ok (pending migration is spliced in and rolled back).
- [ ] **Step 6: Commit** `feat(marketplace): approval columns, trigger and browse policy`.

### Task 2: Pure helpers

**Files:** Modify `src/lib/marketplace/marketplace.ts`, `src/lib/marketplace/marketplace.test.ts`

**Interfaces:**
- Produces: `export type ReviewStatus = "pending" | "approved" | "declined"`; `MarketplaceListing` gains `reviewStatus: ReviewStatus; reviewNote: string | null`; `export const REVIEW_LABELS: Record<ReviewStatus, string>`; `export function isWaiting(l: Pick<MarketplaceListing, "reviewStatus" | "status">): boolean` (pending and status open); `export function savedMessage(l: Pick<MarketplaceListing, "reviewStatus">, isNew: boolean): string`; `export const REVIEW_NOTE_MAX = 300`; `export function cleanReviewNote(note: unknown): string | null` (trim; empty → null; throws `Error("Keep the note under 300 characters.")` when longer).

- [ ] **Step 1: Tests:**
  - `isWaiting` true for pending+open; false for pending+closed, approved+open, declined+open.
  - `savedMessage({reviewStatus:"pending"}, true)` → `"Posted. Other Producers see it once a Guild admin approves it."`; `(pending,false)` → `"Saved. It's back with the Guild for approval."`; `(approved,true)` → `"Posted."`; `(approved,false)` → `"Saved."`.
  - `cleanReviewNote("  ")` → null; `cleanReviewNote(" Fix the price ")` → `"Fix the price"`; 301 chars throws.
- [ ] **Step 2: Run** `npx vitest run src/lib/marketplace/marketplace.test.ts` — Expected: FAIL (not exported).
- [ ] **Step 3: Implement** in `marketplace.ts`.
- [ ] **Step 4: Run** same — Expected: PASS. (Type errors elsewhere from the new required fields are fixed in Task 3.)
- [ ] **Step 5: Commit** `feat(marketplace): review helpers`.

### Task 3: Server

**Files:** Modify `src/lib/marketplace/marketplace.server.ts`, `src/lib/guild/guild-shell.server.ts`

**Interfaces:**
- Consumes: Task 1 columns; Task 2 types, `cleanReviewNote`.
- Produces: `reviewListing` server fn, input `{ id: string; approve: boolean; note: string }`, returns `{ ok: true }`, Guild admin only (`requireGuildAdmin`); sets `review_status`, `review_note` (null on approve, `cleanReviewNote(note)` on decline), `reviewed_at = now ISO`. `GuildShellSummary.marketplaceWaiting: number | null` (head-only count: `review_status = 'pending'` and `status = 'open'`, request client; error → null + console.error).

- [ ] **Step 1:** Add `review_status, review_note` to `COLUMNS`, `Row`, and `toListings` mapping.
- [ ] **Step 2:** Browse query in `loadMarketplaceSection` adds `.eq("review_status", "approved")` (Review Focus 4). Update the `saveListing` doc comment ("live at once" → waits for approval unless a Guild admin saves).
- [ ] **Step 3:** Add `reviewListing`; add `marketplaceWaiting` to the summary type, the `empty` object, the `Promise.all`, and the return.
- [ ] **Step 4: Run** `npx tsc --noEmit` — Expected: errors only in UI files Task 4/5 will touch (or none).
- [ ] **Step 5: Commit** `feat(marketplace): review server function and waiting count`.

### Task 4: Guild screens

**Files:** Modify `src/components/guild/GuildMarketplace.tsx`, `src/components/guild/GuildShell.tsx`

**Interfaces:** Consumes `reviewListing`, `isWaiting`, `REVIEW_LABELS`, `REVIEW_NOTE_MAX`, `summary.marketplaceWaiting`.

- [ ] **Step 1:** GuildMarketplace: header text adds "New and changed listings wait for your approval before other Producers see them." New first section "Waiting for approval (N)" (`listings.filter(isWaiting)`, oldest posted first), each row: KindPill, title, `memberName · priceText · Posted date`, buttons View / Approve / Decline. Decline swaps the row's buttons for an input labeled "Note to the Producer (optional)" (`maxLength=REVIEW_NOTE_MAX`), "Send decline" and "Cancel" — same layout as `OfferApprovalsPanel`. Use the existing `run()` with toasts "Approved" / "Declined". Empty: "Nothing waiting." The detail view (View) shows Approve/Decline too only if simple; otherwise Back then act (builder's call).
- [ ] **Step 2:** All listings row text adds ` · ${REVIEW_LABELS[l.reviewStatus]}`.
- [ ] **Step 3:** GuildShell Marketplace link gets the same badge markup as Inquiries when `summary.marketplaceWaiting > 0`, `aria-label={`${n} waiting`}`.
- [ ] **Step 4: Run** `npx tsc --noEmit` and `npx vitest run` — Expected: no new errors; suite green.
- [ ] **Step 5: Commit** `feat(marketplace): approve and decline on Guild > Marketplace`.

### Task 5: Producer screen

**Files:** Modify `src/components/marketplace/MarketplaceSection.tsx`

**Interfaces:** Consumes `savedMessage`, `REVIEW_LABELS`.

- [ ] **Step 1:** Intro adds "A Guild admin approves each new or changed listing before other Producers see it."
- [ ] **Step 2:** `replace()`: shows in Browse only if `isPublished && open && reviewStatus === "approved"`. `onSaved` note uses `savedMessage(listing, editing === "new")`.
- [ ] **Step 3:** MyListings: when `reviewStatus !== "approved"`, show a second pill — pending: "Waiting for approval" (amber `bg-[#FBF0D9] text-[#7A5512]`), declined: "Declined" (`bg-[#FBE4E1] text-danger`). Declined rows add a line under the meta: `Guild note: <note>` (when present) and "Edit and save to send it back for approval."
- [ ] **Step 4: Run** `npx tsc --noEmit`, `npx vitest run`, `npm run build` — Expected: clean.
- [ ] **Step 5: Commit** `feat(marketplace): show approval state in My listings`.

### Task 6: Member Guide

**Files:** Modify `docs/member-guide/member-profile-guide.html`; regenerate PDFs.

- [ ] **Step 1:** Producer Marketplace page, step B: replace "It goes live as soon as you press **Post listing**. No need to press Publish, and no Guild review." with "Press **Post listing**. A Guild admin checks each new listing before other Producers see it; until then **My listings** shows **Waiting for approval**." Step C adds: "Changing a listing sends it back for approval (Close and Renew don't). If the Guild declines a listing, **My listings** shows **Declined** and the Guild's note: fix it with **Edit** and save, or **Delete** it." Step A bullet "once your member page is published" adds "and the Guild approves them".
- [ ] **Step 2: Run** `npm run build:guides` — Expected: PDFs rebuilt; Producer PDF page count unchanged (compare `/Count` before/after; if it grows, tighten wording).
- [ ] **Step 3: Commit** `docs(member-guide): marketplace approval`.

### Task 7: Ship to staging (stops for the owner)

- [ ] Final whole-branch review (fresh reviewer), fix Critical/Important.
- [ ] Ask the owner's go for `supabase db push` (shared database: live gets the columns before live code; existing listings are `approved`, and live code's Browse keeps working because the RLS change hides only pending/declined rows, of which none exist yet — but a Producer posting on live before the live code ships would get a pending listing with no way to see why; so ship live soon after).
- [ ] After the push: cherry-pick the branch onto staging, `npm run build`, push staging; owner tries it with the Sample Brewery (draft) — no emails involved.
