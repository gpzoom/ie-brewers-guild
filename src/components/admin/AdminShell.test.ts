import { describe, expect, it } from "vitest";
import { adminNavItemsFor } from "./AdminShell";

describe("adminNavItemsFor: Collaborations", () => {
  it("gives a producer Collaborations right after Marketplace (Edit as them)", () => {
    const paths = adminNavItemsFor("producer").map((i) => i.to);
    expect(paths.indexOf("/admin/collaborations")).toBe(paths.indexOf("/admin/marketplace") + 1);
    const item = adminNavItemsFor("producer").find((i) => i.to === "/admin/collaborations");
    expect(item?.label).toBe("Collaborations");
  });

  it("leaves it out for Mobile and Affiliate members", () => {
    for (const type of ["mobile", "allied"] as const) {
      expect(adminNavItemsFor(type).map((i) => i.to)).not.toContain("/admin/collaborations");
    }
  });
});
