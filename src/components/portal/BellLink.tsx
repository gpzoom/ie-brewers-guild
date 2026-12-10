import { Link } from "@tanstack/react-router";

/**
 * The bell sits on the dark top bar (AppTopBar), so it uses the bar's light
 * text and hover, like topBarOutlineClass -- dark ink barely showed there.
 */
export const bellLinkClass =
  "relative inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-canvas transition-colors hover:bg-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-bright";

/** The portal's bell: Notifications, with the unread count (hidden at 0). */
export function BellLink({ count }: { count: number }) {
  return (
    <Link
      to="/portal/$section"
      params={{ section: "notifications" }}
      aria-label={count > 0 ? `Notifications, ${count} unread` : "Notifications"}
      className={bellLinkClass}
    >
      <svg
        width="20"
        height="20"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9" />
        <path d="M10.3 21a1.94 1.94 0 0 0 3.4 0" />
      </svg>
      {count > 0 && (
        <span
          aria-hidden="true"
          className="absolute right-0.5 top-0.5 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-[#B42318] px-1 text-[11px] font-semibold leading-none text-white"
        >
          {count > 99 ? "99+" : count}
        </span>
      )}
    </Link>
  );
}
