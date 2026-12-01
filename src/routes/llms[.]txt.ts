import { createFileRoute } from "@tanstack/react-router";
import { buildLlmsTxt } from "@/lib/seo/llms";
import { readPublishedMembers } from "@/lib/seo/published-members.server";

export const Route = createFileRoute("/llms.txt")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        try {
          const members = await readPublishedMembers();
          return new Response(buildLlmsTxt(new URL(request.url).origin, members), {
            headers: {
              "Content-Type": "text/plain; charset=utf-8",
              "Cache-Control": "public, max-age=3600",
            },
          });
        } catch {
          return new Response("Temporarily unavailable", { status: 503, headers: { "Retry-After": "300" } });
        }
      },
    },
  },
});
