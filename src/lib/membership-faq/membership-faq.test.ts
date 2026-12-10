import { describe, expect, it } from "vitest";
import { faqText } from "@/lib/seo/faq";
import { MEMBERSHIP_FAQ, membershipFaqJsonLd, nextOpen } from "./membership-faq";

describe("MEMBERSHIP_FAQ", () => {
  it("has questions with unique, non-empty ids", () => {
    expect(MEMBERSHIP_FAQ.length).toBeGreaterThanOrEqual(8);
    const ids = MEMBERSHIP_FAQ.map((q) => q.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const q of MEMBERSHIP_FAQ) {
      expect(q.id).toMatch(/^[a-z0-9-]+$/);
      expect(q.question.trim()).not.toBe("");
    }
  });

  it("answers every question (no placeholders left, owner 2026-12-07)", () => {
    for (const q of MEMBERSHIP_FAQ) expect(q.answer, q.id).not.toBeNull();
  });

  it("states the dues and drops the license question", () => {
    const dues = MEMBERSHIP_FAQ.find((q) => q.id === "dues");
    expect(JSON.stringify(dues?.answer)).toContain("$200 per calendar year");
    expect(MEMBERSHIP_FAQ.some((q) => q.id === "license")).toBe(false);
  });

  it("says there's no charge until Feb 1, 2027 (registering on Zeffy is $0, no code), and the $200 link comes in mid-January", () => {
    const dues = faqText(MEMBERSHIP_FAQ.find((q) => q.id === "dues")?.answer ?? []);
    expect(dues).toContain(
      "Until February 1, 2027 there's no charge: right after you submit your application, register on Zeffy for $0.",
    );
    expect(dues).not.toMatch(/FY26|100% off/);
    expect(dues).toContain("Your $200 yearly dues are due by February 1, 2027. We'll send you the payment link in mid-January.");
    expect(dues).not.toContain("refund");
  });
});

describe("nextOpen (one answer open at a time)", () => {
  it("opens the clicked question when none is open", () => {
    expect(nextOpen(null, "a")).toBe("a");
  });
  it("switches to the clicked question, closing the open one", () => {
    expect(nextOpen("a", "b")).toBe("b");
  });
  it("closes the open question when it's clicked again", () => {
    expect(nextOpen("a", "a")).toBeNull();
  });
});

describe("membershipFaqJsonLd", () => {
  it("lists only questions that have an answer", () => {
    const ld = membershipFaqJsonLd(
      [
        { id: "a", question: "Q1?", answer: ["Yes, see ", { text: "Join", to: "/join" }, "."] },
        { id: "b", question: "Q2?", answer: null },
      ],
      "https://example.com/membershipfaq",
    );
    expect(ld["@type"]).toBe("FAQPage");
    const entities = ld.mainEntity as Array<{ name: string; acceptedAnswer: { text: string } }>;
    expect(entities).toHaveLength(1);
    expect(entities[0].name).toBe("Q1?");
    expect(entities[0].acceptedAnswer.text).toBe("Yes, see Join.");
  });
});
