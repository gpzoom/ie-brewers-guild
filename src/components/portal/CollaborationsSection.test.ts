import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { COLLABORATIONS_PREVIEW_PDF, COLLABORATIONS_REPLY_TO, CollaborationsSection } from "./CollaborationsSection";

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

  it("says nothing is built yet and never mentions a meeting", () => {
    expect(html).toMatch(/not built yet/i);
    expect(html).not.toMatch(/meeting/i);
  });

  it("has a Reply button under the PDF that emails the webmaster with the questions", () => {
    expect(COLLABORATIONS_REPLY_TO).toBe("webmaster@iscbrewersguild.org");
    const iframeAt = html.indexOf("<iframe");
    const replyAt = html.indexOf('href="mailto:webmaster@iscbrewersguild.org?');
    expect(iframeAt).toBeGreaterThan(-1);
    expect(replyAt).toBeGreaterThan(iframeAt);
    expect(html).toContain("Reply with your answers");
    const href = decodeURIComponent(html.slice(replyAt).split('"')[1].replace(/&amp;/g, "&"));
    expect(href).toContain("subject=Collaborations feedback");
    expect(href).toContain("1. Would you use it?");
    expect(href).toContain("5. Anything missing?");
    expect(href).not.toMatch(/Approval|Who can see it/);
  });
});
