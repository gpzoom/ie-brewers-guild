/**
 * /contact's search params. `?about=membership` comes from the Membership
 * questions page's "Ask us" links and tags the message as a membership lead
 * (owner, 2026-12-06: it replaced the "learn more about becoming a member"
 * checkbox). Any other value is dropped.
 */
export type ContactSearch = { about?: "membership" };

export function parseContactSearch(search: Record<string, unknown>): ContactSearch {
  return search.about === "membership" ? { about: "membership" } : {};
}
