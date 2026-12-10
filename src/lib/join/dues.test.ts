import { describe, expect, it } from "vitest";
import * as dues from "@/lib/join/dues";

describe("dues wording (Zeffy campaign charges $0, owner 2026-12-10)", () => {
  it("never mentions a discount code", () => {
    for (const value of Object.values(dues)) {
      expect(String(value)).not.toMatch(/FY26|coupon|100% off|\bcode\b/i);
    }
  });

  it("tells applicants on the Join form that registering is $0", () => {
    expect(dues.DUES_JOIN_FORM_NOTE).toBe(
      "Membership dues are $200 per calendar year. No charge until February 1, 2027: right after you apply, you register on Zeffy for $0.",
    );
  });

  it("reminds the Guild to check Zeffy before approving", () => {
    expect(dues.CHECK_DUES_BEFORE_APPROVING).toBe("Check Zeffy that they registered before you approve.");
  });
});
