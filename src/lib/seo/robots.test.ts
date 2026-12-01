import { describe, expect, it } from "vitest";
import { buildRobotsTxt, isProductionOrigin } from "./robots";

const LIVE = "https://iscbrewersguild.org";

describe("buildRobotsTxt", () => {
  const txt = buildRobotsTxt(LIVE);

  it("turns away every training bot from the whole site", () => {
    for (const bot of [
      "GPTBot",
      "ClaudeBot",
      "anthropic-ai",
      "CCBot",
      "Google-Extended",
      "Applebot-Extended",
      "meta-externalagent",
      "Bytespider",
    ]) {
      expect(txt).toContain(`User-agent: ${bot}\nDisallow: /\n`);
    }
  });

  it("names the answer bots and keeps them out of private areas", () => {
    expect(txt).toContain("User-agent: OAI-SearchBot");
    expect(txt).toContain("User-agent: PerplexityBot");
    expect(txt).toContain("User-agent: Claude-SearchBot");
    expect(txt).toContain("Disallow: /guild");
    expect(txt).toContain("Disallow: /portal");
    expect(txt).toContain("Disallow: /api/");
  });

  it("signals answer yes, training no, and points to the sitemap", () => {
    expect(txt).toContain("Content-Signal: search=yes, ai-input=yes, ai-train=no");
    expect(txt).toContain("Sitemap: https://iscbrewersguild.org/sitemap.xml");
  });

  it("an answer bot's group never says Disallow: / (whole site)", () => {
    const answerGroup = txt.split("\n\n").find((g) => g.includes("User-agent: OAI-SearchBot"))!;
    expect(answerGroup).not.toMatch(/^Disallow: \/$/m);
  });

  it("staging and any other host: keep every bot out", () => {
    expect(buildRobotsTxt("https://staging.example.workers.dev")).toBe("User-agent: *\nDisallow: /\n");
  });
});

describe("isProductionOrigin", () => {
  it("only the live domain, with or without www", () => {
    expect(isProductionOrigin(LIVE)).toBe(true);
    expect(isProductionOrigin("https://www.iscbrewersguild.org")).toBe(true);
    expect(isProductionOrigin("http://localhost:3000")).toBe(false);
    expect(isProductionOrigin("https://iscbrewersguild.org.evil.test")).toBe(false);
  });
});
