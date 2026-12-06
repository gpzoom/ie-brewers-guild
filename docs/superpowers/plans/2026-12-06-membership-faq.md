# Membership FAQ + Contact joining choice Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans. Steps use checkbox (`- [ ]`) syntax.

**Goal:** A "Thinking about joining?" panel on /contact and a new /membershipfaq accordion page.
**Architecture:** Questions as data in a lib module (like /faq), a small accordion component with pure open/close logic, a static route, and a `?about=membership` search param on /contact.
**Tech Stack:** TanStack Start/Router, React 19, Tailwind, Vitest (renderToStaticMarkup tests).
**Spec:** docs/superpowers/specs/2026-12-06-membership-faq-design.md

## Global Constraints
- US English. Owner-visible copy exactly as in the spec ("I'm ready to join the Guild", "I have some questions before joining").
- No database, email or Member Guide changes.
- Answers present in HTML even when closed (`hidden` attribute), never unmounted.

## Review Focus
1. Keyboard: question buttons reachable by Tab, Enter/Space toggle, aria-expanded/aria-controls correct.
2. `/contact?about=anything-else` must not tag the message as a membership lead.
3. Placeholder answers (`null`) render "Answer coming soon" plus a Contact link, not an empty panel.
4. The Contact form still submits normally with the checkbox gone (wantsMembershipInfo false by default).
5. Sitemap/llms list the new page exactly once.

### Task 1: Questions + accordion logic
**Files:** Create `src/lib/membership-faq/membership-faq.ts`, `src/lib/membership-faq/membership-faq.test.ts`
**Produces:** `MEMBERSHIP_FAQ: MembershipFaqItem[]` (`{ id; question; answer: FaqPart[] | null }`), `nextOpen(current: string | null, clicked: string): string | null`, `membershipFaqJsonLd(items, url)` (skips placeholder answers).
- [ ] Tests: ids unique and non-empty; `nextOpen(null,"a")==="a"`, `nextOpen("a","b")==="b"`, `nextOpen("a","a")===null`; JSON-LD excludes `null` answers.
- [ ] Watch fail, implement, pass, commit.

### Task 2: Accordion component + /membershipfaq route
**Files:** Create `src/components/faq/MembershipFaqAccordion.tsx` (+ `.test.ts`), `src/routes/membershipfaq.tsx`
- [ ] Tests (renderToStaticMarkup): every question is a `<button aria-expanded="false" aria-controls=…>` inside an `<h2>`; every answer present with `hidden`; a `null` answer shows "Answer coming soon" and a `/contact?about=membership` link.
- [ ] Route: title/description/canonical (`https://iscbrewersguild.org/membershipfaq`), JSON-LD, closing "Still have questions? Ask us" + "Ready to apply? Join the Guild".
- [ ] Watch fail, implement, pass, commit.

### Task 3: Contact page panel + `?about=membership`
**Files:** Create `src/lib/contact/contact-search.ts` (+ test); modify `src/routes/contact.tsx`
**Produces:** `parseContactSearch(search: Record<string, unknown>): { about?: "membership" }`
- [ ] Tests: `{about:"membership"}` → `{about:"membership"}`; `{about:"x"}`, `{}` → `{}`.
- [ ] contact.tsx: `validateSearch: parseContactSearch`; initial `wantsMembershipInfo = about === "membership"`; remove the checkbox and the "Ready to apply?" line; add the panel above "Your name"; when tagged, a short line "Your message will go to the Guild as a membership question."; "Send another message" keeps the tag.
- [ ] Watch fail, implement, pass, commit.

### Task 4: Sitemap + llms.txt
**Files:** `src/lib/seo/sitemap.ts`, `src/lib/seo/llms.ts` (+ tests)
- [ ] Tests: PUBLIC_PAGES contains "/membershipfaq" once; llms contains its link.
- [ ] Watch fail, implement, pass, full suite + build, commit, push staging.
