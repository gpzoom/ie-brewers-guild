import { createFileRoute } from "@tanstack/react-router";
import { buildSitemapXml } from "@/lib/seo/sitemap";
import { readPublishedMembers } from "@/lib/seo/published-members.server";

export const Route = createFileRoute("/sitemap.xml")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        try {
          const members = await readPublishedMembers();
          return new Response(buildSitemapXml(new URL(request.url).origin, members), {
            headers: {
              "Content-Type": "application/xml; charset=utf-8",
              "Cache-Control": "public, max-age=3600",
            },
          });
        } catch {
          return new Response("Sitemap temporarily unavailable", {
            status: 503,
            headers: { "Retry-After": "300" },
          });
        }
      },
    },
  },
});
