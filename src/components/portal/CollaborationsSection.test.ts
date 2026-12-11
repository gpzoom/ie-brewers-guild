import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { COLLABORATIONS_PREVIEW_PDF, CollaborationsSection } from "./CollaborationsSection";

describe("Collaborations section (preview for now)", () => {
  const html = renderToStaticMarkup(createElement(CollaborationsSection));

  it("serves the preview PDF from public/", () => {
    expect(COLLABORATIONS_PREVIEW_PDF).toBe("/collaborations-preview.pdf");
    expect(existsSync(resolve(__dirname, "../../../public/collaborations-preview.pdf"))).toBe(true);
  });

  it("shows the PDF and a link that opens it in a new tab", () => {
    expect(html).toContain("<h1");
    expect(html).toContain("Collaborations");
    expect(html).toContain('src="/collaborations-preview.pdf"');
    expect(html).toContain('href="/collaborations-preview.pdf"');
    expect(html).toContain('target="_blank"');
    expect(html).toContain("noopener");
  });

  it("says nothing is built yet and asks for replies by email, not at a meeting", () => {
    expect(html).toMatch(/not built yet/i);
    expect(html).toMatch(/reply to the Guild/i);
    expect(html).not.toMatch(/meeting/i);
  });
});
