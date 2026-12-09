/** Safari's and Chrome's Share button on iPhone: a box with an arrow pointing up out of it. */
export function ShareIcon() {
  return (
    <span className="my-2 flex items-center gap-3">
      <span className="inline-flex h-14 w-14 items-center justify-center rounded-xl border-2 border-current">
        <svg
          viewBox="0 0 24 24"
          width="32"
          height="32"
          fill="none"
          stroke="#0A84FF"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
          role="img"
          aria-label="Share button: a square with an arrow pointing up"
        >
          <path d="M8.5 9.5H7a1.5 1.5 0 0 0-1.5 1.5v8A1.5 1.5 0 0 0 7 20.5h10a1.5 1.5 0 0 0 1.5-1.5v-8A1.5 1.5 0 0 0 17 9.5h-1.5" />
          <path d="M12 14V3.5" />
          <path d="M8.5 7 12 3.5 15.5 7" />
        </svg>
      </span>
      <span className="text-sm">The Share button (a square with an arrow pointing up)</span>
    </span>
  );
}
