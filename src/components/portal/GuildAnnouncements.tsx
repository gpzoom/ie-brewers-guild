import { useEffect, useState } from "react";
import { useRouter } from "@tanstack/react-router";
import { listAnnouncements, markAnnouncementRead } from "@/lib/notifications/announcements.server";
import type { Announcement } from "@/lib/notifications/announcements";

/**
 * "From the Guild" in Notifications (spec 2026-12-09): the Guild's
 * announcements to this business, newest first, unread in bold. Opening
 * one marks it read (never while a Guild admin is editing as the member).
 * The body is the broadcast's own sanitized HTML, shown as the email showed it.
 */
function when(iso: string): string {
  return new Intl.DateTimeFormat("en-US", {
    timeZone: "America/Los_Angeles",
    month: "short",
    day: "numeric",
    year: "numeric",
  }).format(new Date(iso));
}

export function GuildAnnouncements({ surface }: { surface: "portal" | "admin" }) {
  const router = useRouter();
  const [items, setItems] = useState<Announcement[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    listAnnouncements({ data: { surface } })
      .then(setItems)
      .catch((e) => {
        console.error("GuildAnnouncements", e);
        setError("Couldn't load the Guild's announcements. Try again later.");
      });
  }, [surface]);

  function onOpen(item: Announcement) {
    if (surface === "admin" || item.read) return;
    setItems((list) => list?.map((i) => (i.id === item.id ? { ...i, read: true } : i)) ?? null);
    markAnnouncementRead({ data: { id: item.id } })
      .then(() => router.invalidate())
      .catch((e) => console.error("markAnnouncementRead", e));
  }

  if (error) {
    return (
      <p role="alert" className="text-[13px] text-[#B42318]">
        {error}
      </p>
    );
  }
  if (!items || items.length === 0) return null;

  return (
    <section className="flex flex-col gap-3" aria-labelledby="from-the-guild">
      <h2
        id="from-the-guild"
        className="text-[11px] font-semibold uppercase tracking-[0.1em] text-ink-muted"
      >
        From the Guild
      </h2>
      <ul className="flex flex-col gap-3">
        {items.map((item) => (
          <li key={item.id} className="rounded-[12px] border border-canvas-border bg-white px-[18px] py-[15px]">
            <details onToggle={(e) => (e.currentTarget as HTMLDetailsElement).open && onOpen(item)}>
              <summary className="flex cursor-pointer flex-wrap items-center gap-[9px]">
                <span className={`text-[15px] text-ink ${item.read ? "font-normal" : "font-semibold"}`}>
                  {item.title}
                </span>
                {!item.read && <span className="sr-only">(unread)</span>}
                <span className="text-[12px] text-ink-subtle">{when(item.sentAt)}</span>
              </summary>
              <div
                className="prose-sm mt-2.5 max-w-none break-words text-[14px] leading-normal text-ink [&_a]:underline [&_p]:my-2"
                // Sanitized when the broadcast was sent (sanitizeBroadcastHtml) or escaped (push only).
                dangerouslySetInnerHTML={{ __html: item.bodyHtml }}
              />
              {item.attachments.length > 0 && (
                <ul className="mt-2 flex flex-col gap-1">
                  {item.attachments.map((a) => (
                    <li key={a.url}>
                      <a href={a.url} target="_blank" rel="noopener noreferrer" className="text-[13px] underline">
                        {a.filename}
                      </a>
                    </li>
                  ))}
                </ul>
              )}
            </details>
          </li>
        ))}
      </ul>
    </section>
  );
}
