import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { MaintenanceMode } from "@/components/site/MaintenanceMode";
import { UnderConstruction } from "@/components/site/UnderConstruction";
import { GUILD_PUBLIC_EMAIL } from "@/lib/email/build-email-content";

describe("the Guild's public email address", () => {
  it("is hello@iscbrewersguild.org", () => {
    expect(GUILD_PUBLIC_EMAIL).toBe("hello@iscbrewersguild.org");
  });

  for (const [name, Page] of [
    ["MaintenanceMode", MaintenanceMode],
    ["UnderConstruction", UnderConstruction],
  ] as const) {
    it(`${name} shows and links hello@, not the Gmail`, () => {
      const html = renderToStaticMarkup(createElement(Page));
      expect(html).toContain('href="mailto:hello@iscbrewersguild.org"');
      expect(html).toContain("hello@iscbrewersguild.org</a>");
      expect(html).not.toContain("gmail.com");
    });
  }
});
