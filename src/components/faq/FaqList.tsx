import { Link } from "@tanstack/react-router";
import type { FaqItem } from "@/lib/seo/faq";

/**
 * The FAQ as plain headings and paragraphs (no accordion): every answer is
 * visible to visitors, screen readers and AI tools without a click.
 */
export function FaqList({ items }: { items: FaqItem[] }) {
  return (
    <div className="flex flex-col gap-3">
      {items.map((q) => (
        <section
          key={q.id}
          id={q.id}
          aria-labelledby={`${q.id}-q`}
          className="scroll-mt-24 rounded-[14px] border border-border bg-[#1E1915] px-5 py-4"
        >
          <h2 id={`${q.id}-q`} className="font-display text-lg font-extrabold text-foreground lg:text-xl">
            {q.question}
          </h2>
          <p className="mt-2 text-[15px] leading-relaxed text-muted-foreground lg:text-base">
            {q.answer.map((part, i) =>
              typeof part === "string" ? (
                <span key={i}>{part}</span>
              ) : (
                <Link key={i} to={part.to} className="font-semibold text-foreground underline underline-offset-2 hover:text-primary">
                  {part.text}
                </Link>
              ),
            )}
          </p>
        </section>
      ))}
    </div>
  );
}
