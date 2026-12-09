import { useEffect, useState } from "react";
import { Link } from "@tanstack/react-router";
import { BANNER_DISMISSED_KEY, currentSubscription } from "@/lib/push/push-browser";

/**
 * "Get Guild alerts on your phone →" across the portal (spec 2026-12-09).
 * Hidden while a Guild admin edits as the member, once this device has
 * notifications on, or after Dismiss (remembered on this device). Shown only
 * after mount, so the server render never flashes it.
 */
export function PhoneNotificationsBanner({ readOnly }: { readOnly: boolean }) {
  const [show, setShow] = useState(false);

  useEffect(() => {
    if (readOnly) return;
    let cancelled = false;
    (async () => {
      try {
        if (localStorage.getItem(BANNER_DISMISSED_KEY) === "1") return;
      } catch {
        // Storage blocked: still offer it.
      }
      const sub = await currentSubscription().catch(() => null);
      if (!cancelled && !sub) setShow(true);
    })();
    return () => {
      cancelled = true;
    };
  }, [readOnly]);

  if (!show) return null;

  function dismiss() {
    try {
      localStorage.setItem(BANNER_DISMISSED_KEY, "1");
    } catch {
      // Ignore: it just comes back next visit.
    }
    setShow(false);
  }

  return (
    <div className="mb-5 flex flex-wrap items-center gap-x-3 gap-y-1 rounded-[11px] border border-canvas-border bg-white px-[17px] py-[11px] text-[13px] text-ink md:mb-6">
      <span aria-hidden="true">🔔</span>
      <Link to="/portal/$section" params={{ section: "notifications" }} className="min-w-0 flex-1 font-semibold text-ink underline underline-offset-2">
        Get Guild alerts on your phone →
      </Link>
      <button
        type="button"
        onClick={dismiss}
        className="text-[13px] text-ink-muted underline underline-offset-2 hover:text-ink"
      >
        Dismiss
      </button>
    </div>
  );
}
