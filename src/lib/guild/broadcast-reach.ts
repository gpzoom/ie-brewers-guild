import { buildRecipients, matchMembers } from "@/lib/guild/broadcast-audience";
import type { BroadcastGate } from "@/lib/guild/broadcast-core";
import type { PushSite } from "@/lib/push/push-core";

/**
 * "Who's reachable" on the Broadcast screen (owner, 2026-12-09): for every
 * active business (published or draft), its people, whether each gets Guild
 * emails (or unsubscribed, and when), and how many devices have phone
 * notifications on, on this site. Read-only; super admin only.
 */
export type Reachability = {
  totals: { emailPeople: number; unsubscribed: number; pushPeople: number; pushMembers: number };
  members: {
    memberId: string;
    name: string;
    people: {
      userId: string;
      email: string | null;
      role: string;
      unsubscribedAt: string | null;
      pushDevices: number;
    }[];
  }[];
};

const ROLE_ORDER: Record<string, number> = { owner: 0, co_owner: 1, editor: 2, media_events: 3 };

export async function loadReachabilityCore(gate: BroadcastGate, site: PushSite | null): Promise<Reachability> {
  await gate.requireSuperAdmin("see who's reachable");
  const store = await gate.openStore();
  const active = matchMembers(await store.listMembers(), { type: "all" });
  const userRows = active.length > 0 ? await store.listMemberUsers(active.map((m) => m.id)) : [];
  const userIds = [...new Set(userRows.map((r) => r.user_id))];
  const [emails, unsubscribed, unsubscribeDates, devices] = await Promise.all([
    userIds.length > 0 ? store.emailsFor(userIds) : Promise.resolve(new Map<string, string | null>()),
    store.unsubscribedUserIds(),
    store.unsubscribeDates(),
    site ? store.pushDeviceCounts(site) : Promise.resolve(new Map<string, number>()),
  ]);

  const emailPeople = buildRecipients(active, userRows, emails, unsubscribed).recipients.length;
  const pushPeople = userIds.filter((id) => (devices.get(id) ?? 0) > 0).length;
  const unsubscribedCount = userIds.filter((id) => unsubscribed.has(id)).length;

  let pushMembers = 0;
  const members = [...active]
    .sort((a, b) => a.business_name.localeCompare(b.business_name))
    .map((m) => {
      const people = userRows
        .filter((r) => r.member_id === m.id)
        .sort(
          (a, b) =>
            (ROLE_ORDER[a.role ?? ""] ?? 9) - (ROLE_ORDER[b.role ?? ""] ?? 9) || a.created_at.localeCompare(b.created_at),
        )
        .map((r) => ({
          userId: r.user_id,
          email: emails.get(r.user_id) ?? null,
          role: r.role ?? "",
          unsubscribedAt: unsubscribed.has(r.user_id) ? (unsubscribeDates.get(r.user_id) ?? null) : null,
          pushDevices: devices.get(r.user_id) ?? 0,
        }));
      if (people.some((p) => p.pushDevices > 0)) pushMembers++;
      return { memberId: m.id, name: m.business_name, people };
    });

  return { totals: { emailPeople, unsubscribed: unsubscribedCount, pushPeople, pushMembers }, members };
}
