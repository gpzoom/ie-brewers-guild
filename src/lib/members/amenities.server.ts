import { createServerFn } from "@tanstack/react-start";
import { getSupabaseServerClientForRequest } from "@/lib/supabase/server";
import { recordAuditLogIfImpersonating } from "@/lib/guild/audit-log.server";
import { cleanAmenities, type AmenityKey } from "@/lib/members/amenities";

/**
 * The Amenities card's reads and saves. Both go through security-definer
 * functions (20261202100000_member_amenities.sql), which check the caller:
 * the brewery's owner, co-owners and editors confirm (public straight away);
 * a Guild admin, including Edit as them, only suggests (owner, 2026-12-01).
 */

export type AmenityState = {
  amenities: AmenityKey[];
  suggestions: AmenityKey[];
  confirmed: boolean;
  /** True for the brewery's own people; false for a Guild admin (suggest only). */
  canConfirm: boolean;
};

export function toAmenityState(raw: unknown): AmenityState {
  const r = (raw ?? {}) as Record<string, unknown>;
  return {
    amenities: cleanAmenities(r.amenities),
    suggestions: cleanAmenities(r.suggestions),
    confirmed: typeof r.confirmed_at === "string" && r.confirmed_at.length > 0,
    canConfirm: r.can_confirm === true,
  };
}

export const getMemberAmenityState = createServerFn({ method: "GET" })
  .inputValidator((data: { memberId: string }) => ({ memberId: String(data?.memberId ?? "") }))
  .handler(async ({ data }): Promise<AmenityState> => {
    const supabase = await getSupabaseServerClientForRequest();
    const { data: raw, error } = await supabase.rpc("get_member_amenity_state", { p_member_id: data.memberId });
    if (error) throw new Error(error.message);
    return toAmenityState(raw);
  });

export const saveMemberAmenities = createServerFn({ method: "POST" })
  .inputValidator((data: { memberId: string; amenities: string[] }) => ({
    memberId: String(data?.memberId ?? ""),
    amenities: cleanAmenities(data?.amenities),
  }))
  .handler(async ({ data }): Promise<{ result: "confirmed" | "suggested" }> => {
    const supabase = await getSupabaseServerClientForRequest();
    const { data: result, error } = await supabase.rpc("save_member_amenities", {
      p_member_id: data.memberId,
      p_amenities: data.amenities,
    });
    if (error) throw new Error(error.message);
    await recordAuditLogIfImpersonating({
      memberId: data.memberId,
      tableName: "members",
      rowId: data.memberId,
      action: "update",
    });
    return { result: result === "confirmed" ? "confirmed" : "suggested" };
  });
