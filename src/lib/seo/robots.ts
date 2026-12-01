/**
 * robots.txt (docs/superpowers/specs/2026-12-01-ai-search-phase-1-design.md).
 * Owner, 2026-12-01: AI may ANSWER questions with the site's content, but may
 * not TRAIN on it. Answer/search bots get the public site; training bots get
 * nothing. Any host other than the live domain (staging, previews, local)
 * keeps every bot out, so the test copy never shows up in search or answers.
 */

const PRODUCTION_HOSTS = new Set(["iscbrewersguild.org", "www.iscbrewersguild.org"]);

const TRAINING_BOTS = [
  "GPTBot",
  "ClaudeBot",
  "anthropic-ai",
  "CCBot",
  "Google-Extended",
  "Applebot-Extended",
  "meta-externalagent",
  "Bytespider",
];

const ANSWER_BOTS = [
  "Googlebot",
  "Bingbot",
  "OAI-SearchBot",
  "ChatGPT-User",
  "PerplexityBot",
  "Perplexity-User",
  "Claude-SearchBot",
  "Claude-User",
  "Applebot",
  "DuckDuckBot",
];

/** Signed-in areas, one-time links and test pages: never worth indexing. */
const PRIVATE_PATHS = [
  "/guild",
  "/portal",
  "/admin",
  "/api/",
  "/auth",
  "/card",
  "/scanner",
  "/signin",
  "/s/",
  "/t/",
  "/p/",
  "/send/",
  "/visit/",
  "/unsubscribe/",
  "/maintenance",
  "/survey-results",
  "/members-1",
  "/members-2",
  "/join/finish",
  "/trail/joined",
];

export function isProductionOrigin(origin: string): boolean {
  try {
    const url = new URL(origin);
    return url.protocol === "https:" && PRODUCTION_HOSTS.has(url.hostname);
  } catch {
    return false;
  }
}

export function buildRobotsTxt(origin: string): string {
  if (!isProductionOrigin(origin)) return "User-agent: *\nDisallow: /\n";

  const training = TRAINING_BOTS.map((bot) => `User-agent: ${bot}\nDisallow: /\n`).join("\n");
  const allowed = [
    ...["*", ...ANSWER_BOTS].map((bot) => `User-agent: ${bot}`),
    "Content-Signal: search=yes, ai-input=yes, ai-train=no",
    "Allow: /",
    ...PRIVATE_PATHS.map((path) => `Disallow: ${path}`),
  ].join("\n");

  return [
    "# Inland Southern California Brewers Guild",
    "# AI tools may use this site to answer questions; they may not train on it.",
    "",
    training,
    `${allowed}\n`,
    `Sitemap: ${origin}/sitemap.xml\n`,
  ].join("\n");
}
