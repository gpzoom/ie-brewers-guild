import { describe, expect, it } from "vitest";
import { topBarOutlineClass } from "@/components/shell/AppChrome";
import { bellLinkClass } from "@/components/portal/BellLink";

describe("BellLink on the dark top bar", () => {
  it("uses the top bar's light text color, not dark ink", () => {
    expect(bellLinkClass).toContain("text-canvas");
    expect(bellLinkClass).not.toMatch(/\btext-ink\b/);
    expect(topBarOutlineClass).toContain("text-canvas");
  });

  it("hovers and focuses like the top bar's other buttons", () => {
    expect(bellLinkClass).toContain("hover:bg-white/10");
    expect(bellLinkClass).toContain("focus-visible:ring-brand-bright");
  });
});
