import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { ApplicationReceivedCard } from "@/components/join/ApplicationReceivedCard";
import { MEMBERSHIP_DUES_URL } from "@/lib/join/dues";

const html = renderToStaticMarkup(
  createElement(ApplicationReceivedCard, { email: "  Sam@Example.com " }),
);
const text = html
  .replace(/<[^>]+>/g, " ")
  .replace(/&#x27;|&#39;/g, "'")
  .replace(/\s+/g, " ");

describe("Application received screen (free-registration promo, owner 2026-12-10)", () => {
  it("leads with the big, bold no-dues line and the 100% off code", () => {
    expect(html).toMatch(/<strong[^>]*>No dues until February 1, 2027<\/strong>/);
    expect(html).toMatch(/<strong[^>]*>Use code FY26 on Zeffy for 100% off<\/strong>/);
  });

  it("says the $200 is due by Feb 1 and the payment link comes in mid-January", () => {
    expect(text).toContain(
      "Your $200 yearly dues are due by February 1, 2027. We'll send you the payment link in mid-January.",
    );
    expect(text).not.toContain("refund");
    expect(text).not.toContain("Pay $200");
  });

  it("links to Zeffy to register, then explains sign-in, approval, Draft and Publish", () => {
    expect(html).toContain(`href="${MEMBERSHIP_DUES_URL}"`);
    expect(text).toContain("Register FREE on Zeffy");
    expect(text).not.toContain("free with code");
    expect(text).toContain("Sign in with sam@example.com to add your business details.");
    expect(text).toContain(
      "Once the Guild approves you, we'll email you. Your page starts in Draft mode: sign in, finish your profile and click Publish to go live.",
    );
  });
});
