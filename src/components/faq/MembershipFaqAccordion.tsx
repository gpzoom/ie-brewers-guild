import { Link } from "@tanstack/react-router";
import { useState } from "react";
import { nextOpen, type MembershipFaqItem } from "@/lib/membership-faq/membership-faq";
import { cn } from "@/lib/utils";

const linkClass = "font-semibold text-foreground underline underline-offset-2 hover:text-primary";

/**
 * /membershipfaq's questions (owner, 2026-12-06): every question visible, its
 * answer opens from the + icon (the whole row is the button), and opening one
 * closes the one that was open. Closed answers stay in the HTML with `hidden`,
 * so search engines, AI tools and find-in-page can still read them.
 */
export function MembershipFaqAccordion({ items }: { items: MembershipFaqItem[] }) {
  const [open, setOpen] = useState<string | null>(null);

  return (
    <div className="flex flex-col gap-3">
      {items.map((q) => {
        const isOpen = open === q.id;
        const buttonId = `mfaq-${q.id}`;
        const answerId = `mfaq-${q.id}-answer`;
        return (
          <section key={q.id} id={q.id} className="scroll-mt-24 rounded-[14px] border border-border bg-[#1E1915]">
            <h2 className="font-display text-lg font-extrabold normal-case text-foreground lg:text-xl">
              <button
                type="button"
                id={buttonId}
                aria-expanded={isOpen}
                aria-controls={answerId}
                onClick={() => setOpen((current) => nextOpen(current, q.id))}
                className="flex min-h-11 w-full items-center justify-between gap-4 rounded-[14px] px-5 py-4 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
              >
                <span>{q.question}</span>
                <PlusIcon open={isOpen} />
              </button>
            </h2>
            <div
              id={answerId}
              role="region"
              aria-labelledby={buttonId}
              hidden={!isOpen}
              className="px-5 pb-4 text-[15px] leading-relaxed text-muted-foreground lg:text-base"
            >
              {q.answer ? (
                <p>
                  {q.answer.map((part, i) =>
                    typeof part === "string" ? (
                      <span key={i}>{part}</span>
                    ) : (
                      <Link key={i} to={part.to} className={linkClass}>
                        {part.text}
                      </Link>
                    ),
                  )}
                </p>
              ) : (
                <p>
                  Answer coming soon. Until then,{" "}
                  <Link to="/contact" search={{ about: "membership" }} className={linkClass}>
                    ask us
                  </Link>
                  .
                </p>
              )}
            </div>
          </section>
        );
      })}
    </div>
  );
}

/** A + that turns into an × when the answer is open. */
function PlusIcon({ open }: { open: boolean }) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-border text-primary transition-transform duration-200",
        open && "rotate-45",
      )}
    >
      <svg width="14" height="14" viewBox="0 0 14 14" fill="none">
        <path d="M7 1v12M1 7h12" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
      </svg>
    </span>
  );
}
