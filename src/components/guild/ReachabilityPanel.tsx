import { useState } from "react";
import { getReachability, type Reachability } from "@/lib/guild/broadcast.server";

/**
 * "Who's reachable" beside the audience picker (owner, 2026-12-09): how many
 * people get Guild emails, who unsubscribed (and when), and who has phone
 * notifications on. Collapsed by default; loads when opened. Read-only.
 */

const ROLE_LABELS: Record<string, string> = {
  owner: "Owner",
  co_owner: "Co-owner",
  editor: "Editor",
  media_events: "Media & events",
};

function shortDate(iso: string): string {
  return new Intl.DateTimeFormat("en-US", { timeZone: "America/Los_Angeles", month: "short", day: "numeric" }).format(
    new Date(iso),
  );
}

function plural(n: number, one: string, many: string): string {
  return `${n} ${n === 1 ? one : many}`;
}

export function ReachabilityPanel() {
  const [data, setData] = useState<Reachability | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  function onToggle(open: boolean) {
    if (!open || data || loading) return;
    setLoading(true);
    setError(null);
    getReachability()
      .then(setData)
      .catch((e) => setError(e instanceof Error ? e.message : "Couldn't load who's reachable. Try again."))
      .finally(() => setLoading(false));
  }

  return (
    <details
      className="max-w-[820px] rounded-[10px] border border-canvas-border bg-white px-3.5 py-2.5 text-[13px] text-ink"
      onToggle={(e) => onToggle((e.currentTarget as HTMLDetailsElement).open)}
    >
      <summary className="cursor-pointer font-medium">Who's reachable</summary>
      <div className="mt-3 flex flex-col gap-3">
        {loading && <p className="text-ink-muted">Loading…</p>}
        {error && (
          <p role="alert" className="text-danger">
            {error}
          </p>
        )}
        {data && (
          <>
            <p>
              Email: {plural(data.totals.emailPeople, "person", "people")} · Unsubscribed: {data.totals.unsubscribed} ·
              Phone notifications: {plural(data.totals.pushPeople, "person", "people")} at{" "}
              {plural(data.totals.pushMembers, "business", "businesses")}
            </p>
            <ul className="flex max-h-96 flex-col gap-2.5 overflow-y-auto">
              {data.members.map((m) => (
                <li key={m.memberId} className="border-t border-[#F0EBE3] pt-2">
                  <p className="font-semibold">{m.name}</p>
                  {m.people.length === 0 ? (
                    <p className="text-ink-muted">No one on the team yet.</p>
                  ) : (
                    <ul className="flex flex-col gap-0.5">
                      {m.people.map((person) => (
                        <li key={person.userId} className="break-words text-[12px] text-[#3A332C]">
                          {person.email ?? "No email"} · {ROLE_LABELS[person.role] ?? person.role}
                          {person.unsubscribedAt && ` · Unsubscribed from emails on ${shortDate(person.unsubscribedAt)}`}
                          {person.pushDevices > 0 &&
                            ` · Phone notifications: ${plural(person.pushDevices, "device", "devices")}`}
                        </li>
                      ))}
                    </ul>
                  )}
                </li>
              ))}
            </ul>
          </>
        )}
      </div>
    </details>
  );
}
