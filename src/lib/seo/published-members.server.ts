import { getSupabaseServerClient } from "@/lib/supabase/server";
import { getMaintenanceMode } from "@/lib/site/maintenance.server";
import type { SeoMember } from "@/lib/seo/sitemap";

/**
 * Published members for sitemap.xml and llms.txt. Anonymous client (RLS
 * already limits it to published rows) plus an explicit status filter, so a
 * draft or a Sample member never leaks into what AI tools read. Throws on a
 * database error: the routes answer 503 rather than serve a list missing
 * every member.
 */
export async function readPublishedMembers(): Promise<SeoMember[]> {
  // Maintenance Mode is when Sample members get published for testing
  // (feedback_maintenance_mode_for_samples); answer "try later" instead.
  if (await getMaintenanceMode()) throw new Error("Maintenance mode.");
  const supabase = await getSupabaseServerClient();
  const { data, error } = await supabase
    .from("members")
    .select("slug, business_name, city, member_type, updated_at")
    .eq("status", "published")
    .order("business_name", { ascending: true });
  if (error) throw new Error("Couldn't read members.");
  return (data ?? []) as SeoMember[];
}
