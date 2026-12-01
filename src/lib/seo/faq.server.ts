import { createServerFn } from "@tanstack/react-start";
import { getRequest } from "@tanstack/react-start/server";
import { getSupabaseServerClient } from "@/lib/supabase/server";
import { loadDirectory } from "@/lib/members/directory.server";
import { isJoinOpen } from "@/lib/join/join-guards.server";
import { buildFaq, faqFacts, type FaqItem } from "@/lib/seo/faq";

/**
 * /faq data, read with the ANON client (RLS: published members only), per
 * request, so counts, regions and the Join answer follow the live site.
 */
export const getFaqData = createServerFn({ method: "GET" }).handler(
  async (): Promise<{ items: FaqItem[]; siteOrigin: string }> => {
    const [{ rows }, joinOpen] = await Promise.all([
      loadDirectory(await getSupabaseServerClient()),
      isJoinOpen().catch(() => false),
    ]);
    const members = rows.map((r) => ({
      slug: r.slug,
      business_name: r.business_name,
      city: r.city,
      member_type: r.member_type,
      business_id: r.business_id,
    }));
    return { items: buildFaq(faqFacts(members, joinOpen)), siteOrigin: new URL(getRequest().url).origin };
  },
);
