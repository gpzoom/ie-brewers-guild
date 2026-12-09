import { describe, expect, it } from "vitest";
import { visibleAnnouncements, type AnnouncementRow } from "./announcements";

const ME = "11111111-1111-4111-8111-111111111111";
const OTHER = "22222222-2222-4222-8222-222222222222";

const row = (over: Partial<AnnouncementRow>): AnnouncementRow => ({
  id: "a",
  site: "live",
  status: "sent",
  sent_at: "2026-12-10T12:00:00Z",
  audience_member_ids: [ME],
  subject: "Meeting",
  body_html: "<p>x</p>",
  attachments: [],
  push_sent: null,
  ...over,
});

const viewer = { site: "live" as const, memberId: ME, joinedAt: "2026-12-01T00:00:00Z" };
const ids = (rows: AnnouncementRow[]) => rows.map((r) => r.id);

describe("visibleAnnouncements", () => {
  it("only this site's announcements (never one from before launch)", () => {
    const rows = [row({ id: "live" }), row({ id: "staging", site: "staging" }), row({ id: "old", site: null })];
    expect(ids(visibleAnnouncements(rows, viewer))).toEqual(["live"]);
  });
  it("only sent or sending, never scheduled, canceled or failed", () => {
    const rows = ["sent", "sending", "scheduled", "canceled", "failed"].map((status) => row({ id: status, status }));
    expect(ids(visibleAnnouncements(rows, viewer)).sort()).toEqual(["sending", "sent"]);
  });
  it("a failed send still shows when its push went out (the push says to look here)", () => {
    const rows = [row({ id: "pushed", status: "failed", push_sent: 3 }), row({ id: "silent", status: "failed", push_sent: 0 })];
    expect(ids(visibleAnnouncements(rows, viewer))).toEqual(["pushed"]);
  });
  it("only when the audience included this business", () => {
    const rows = [row({ id: "mine" }), row({ id: "theirs", audience_member_ids: [OTHER] }), row({ id: "none", audience_member_ids: null })];
    expect(ids(visibleAnnouncements(rows, viewer))).toEqual(["mine"]);
  });
  it("not ones sent before this person joined the team", () => {
    const rows = [row({ id: "before", sent_at: "2026-11-30T23:59:59Z" }), row({ id: "after", sent_at: "2026-12-01T00:00:00Z" })];
    expect(ids(visibleAnnouncements(rows, viewer))).toEqual(["after"]);
  });
  it("newest first", () => {
    const rows = [row({ id: "older", sent_at: "2026-12-02T00:00:00Z" }), row({ id: "newer", sent_at: "2026-12-09T00:00:00Z" })];
    expect(ids(visibleAnnouncements(rows, viewer))).toEqual(["newer", "older"]);
  });
});
