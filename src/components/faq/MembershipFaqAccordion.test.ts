import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import type { MembershipFaqItem } from "@/lib/membership-faq/membership-faq";

vi.mock("@tanstack/react-router", () => ({
  Link: ({
    children,
    to,
    search,
    className,
  }: {
    children: unknown;
    to: string;
    search?: Record<string, string>;
    className?: string;
  }) => createElement("a", { href: search ? `${to}?${new URLSearchParams(search)}` : to, className }, children as never),
}));

const { MembershipFaqAccordion } = await import("./MembershipFaqAccordion");

const items: MembershipFaqItem[] = [
  { id: "who", question: "Who can join?", answer: ["Producers. See ", { text: "Join the Guild", to: "/join" }, "."] },
  { id: "dues", question: "How much are dues?", answer: null },
];
const html = renderToStaticMarkup(createElement(MembershipFaqAccordion, { items }));

describe("MembershipFaqAccordion", () => {
  it("shows every question as a closed button inside a heading", () => {
    expect(html.match(/<h2[^>]*><button/g)?.length).toBe(2);
    expect(html.match(/aria-expanded="false"/g)?.length).toBe(2);
    expect(html).toContain('aria-controls="mfaq-who-answer"');
    expect(html).toContain("Who can join?");
  });

  it("keeps every answer in the page, hidden until opened", () => {
    expect(html).toMatch(/<div[^>]*id="mfaq-who-answer"[^>]*hidden=""/);
    expect(html).toContain('<a href="/join"');
    expect(html).toContain(">Join the Guild</a>");
  });

  it("shows a placeholder with a way to ask when an answer isn't written yet", () => {
    expect(html).toContain("Answer coming soon.");
    expect(html).toContain('href="/contact?about=membership"');
  });
});
