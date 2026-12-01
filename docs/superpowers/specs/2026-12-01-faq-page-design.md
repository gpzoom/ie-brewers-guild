# FAQ page — design (short)

**Why:** AI answer engines quote short question-and-answer pairs. Audience (owner, 2026-12-01): beer fans looking for where to drink.

**What:** a public `/faq` page with 11 fixed questions (owner chose fixed wording over an editing screen; "dive in", plus "How does a brewery join?"). Answers link to the page with the details. Counts (breweries/craft producers, mobile, affiliates) and region names come from the live published-member list per request. The Join answer follows the `JOIN_OPEN` Worker var: "opens soon, contact us" while closed; "apply on Join the Guild" once open — no deploy needed when the owner opens Join.

**Also:** FAQPage JSON-LD, canonical URL, footer link (Explore), `/faq` in the sitemap and llms.txt. All answers visible without a click (no accordion), each with an anchor id.

**Approaches considered:** (A) fixed text in code, live facts filled in — chosen; (B) editable in Guild Settings — more work, owner declined; (C) fully static text — counts go stale.

**Not in scope:** member-facing changes (no Member Guide update needed).
