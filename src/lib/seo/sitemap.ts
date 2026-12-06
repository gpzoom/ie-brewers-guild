import type { MemberType } from "@/lib/supabase/types";
import { computeBreweryPages } from "@/lib/breweries/regions";

/** A published member, as the sitemap and llms.txt need it. */
export type SeoMember = {
  slug: string;
  business_name: string;
  city: string | null;
  member_type: MemberType;
  updated_at: string;
};

/** The public pages worth indexing (private areas are in robots.ts). */
export const PUBLIC_PAGES = [
  "/",
  "/about",
  "/faq",
  "/members",
  "/events",
  // "/trail" joins this list when the Beer Trail launches (it isn't live yet).
  "/news",
  "/jobs",
  "/join",
  "/membershipfaq",
  "/contact",
  "/privacy",
  "/terms",
];

function xmlEscape(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function lastmod(iso: string): string | null {
  const t = Date.parse(iso);
  return Number.isNaN(t) ? null : new Date(t).toISOString().slice(0, 10);
}

function urlEntry(loc: string, modified: string | null): string {
  return `<url><loc>${xmlEscape(loc)}</loc>${modified ? `<lastmod>${modified}</lastmod>` : ""}</url>`;
}

export function buildSitemapXml(origin: string, members: SeoMember[]): string {
  const breweryPages = computeBreweryPages(members);
  const urls = [
    ...PUBLIC_PAGES.map((path) => urlEntry(`${origin}${path}`, null)),
    ...(breweryPages.length > 0 ? [urlEntry(`${origin}/breweries`, null)] : []),
    ...breweryPages.map((page) => urlEntry(`${origin}/breweries/${page.slug}`, null)),
    ...members.map((m) => urlEntry(`${origin}/members/${m.slug}`, lastmod(m.updated_at))),
  ];
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    ...urls,
    "</urlset>",
    "",
  ].join("\n");
}
