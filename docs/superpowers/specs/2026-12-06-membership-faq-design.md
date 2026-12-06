# Contact "Thinking about joining?" choice + /membershipfaq — short design

Owner request (2026-12-06): on the Contact page, above "Your name", a box with two choices:
"I'm ready to join the Guild" → /join, and "I have some questions before joining" → a new
page /membershipfaq. That page lists membership questions; every question is visible, the answer
opens from an icon, and opening one closes the one that was open. Questions to be settled later;
Claude proposes starters, owner answers or we keep placeholders.

## Why
Prospective members should land on Join or on answers first, instead of writing in with
questions the site can answer. The Contact form keeps working for everyone else (press, beer
fans, events).

## Approaches
- **A. Optional "Thinking about joining?" panel with two link cards (picked: owner said "go with
  your recommendation").** Visitors who aren't joining ignore it and fill in the form.
- B. Required radio choice before the form: blocks non-members and radio buttons that jump to
  another page surprise people. Rejected.
- C. Keep radio buttons inside the form that navigate on select: same surprise, worse keyboard
  behavior (arrow keys would navigate away). Rejected.

## Decisions
- Panel sits inside the Contact card, after the intro, above "Your name". Two whole-card links
  (title + short line + arrow). Not radio buttons (owner agreed).
- The old "Ready to apply? Join the Guild" intro line and the "I want to learn more about becoming
  a member" checkbox are removed; the panel replaces both.
- Membership Lead tagging is kept (Claude's call): /membershipfaq ends with "Still have
  questions? Ask us" linking to `/contact?about=membership`, which pre-sets
  `wantsMembershipInfo` (a short line on the form says the message is about membership). Any
  other arrival leaves it false. No database or email change.
- /membershipfaq: whole question row is the button (icon on the right rotates); one open at a
  time; clicking the open one closes it. Answers stay in the page HTML (`hidden`), so search
  engines, AI tools and find-in-page still read them; FAQPage JSON-LD like /faq.
- Questions live in code (`src/lib/membership-faq/membership-faq.ts`), like /faq. An answer of
  `null` shows "Answer coming soon" with a Contact link — owner fills these before live.
- Added to sitemap and llms.txt. Behind the 21+ age check like other public pages.
- US English. No Member Guide change (public page, not a member screen).

## Left to the builder
Styling within the existing public dark page look (/faq) and Contact card parts.
