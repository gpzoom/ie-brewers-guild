import { InfoBox, primaryButtonClass, secondaryButtonClass } from "@/components/admin/basics/ui";

/** The member preview sent in the Collaborations Broadcast (docs/collaborations/). */
export const COLLABORATIONS_PREVIEW_PDF = "/collaborations-preview.pdf";

/** Where members' answers go (the Reply button). */
export const COLLABORATIONS_REPLY_TO = "webmaster@iscbrewersguild.org";

// The PDF's questions, numbered the same, with room to answer under each.
const REPLY_BODY = [
  "My answers about Collaborations (short answers are perfect):",
  "",
  "1. Would you use it?",
  "",
  "",
  "2. Is the proposed brew date enough to tell whether you can take part?",
  "",
  "",
  "3. Would you also want to message one brewer privately?",
  "",
  "",
  "4. How would you like to hear about new ideas?",
  "",
  "",
  "5. Anything missing?",
  "",
].join("\n");

const REPLY_HREF = `mailto:${COLLABORATIONS_REPLY_TO}?subject=${encodeURIComponent(
  "Collaborations feedback",
)}&body=${encodeURIComponent(REPLY_BODY)}`;

/**
 * Collaborations, for now: the preview PDF members also got by email, while
 * we collect their feedback. The real Collab Board replaces this once built.
 */
export function CollaborationsSection() {
  return (
    <div className="flex flex-col gap-[22px]">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex max-w-[640px] flex-col gap-1.5">
          <h1 className="font-display text-[24px] font-bold leading-[1.15] text-ink md:text-[28px]">
            Collaborations
          </h1>
          <p className="text-pretty text-[13px] text-ink-muted">
            A place for Guild Producers to find each other for brewing collaborations. It's not built yet: here's
            what it could look like, and the questions we'd love your answers to.
          </p>
        </div>
        <a
          href={COLLABORATIONS_PREVIEW_PDF}
          target="_blank"
          rel="noopener noreferrer"
          className={primaryButtonClass}
        >
          Open the PDF
        </a>
      </header>

      <InfoBox>
        <p className="text-[13px]">
          <b className="text-ink">To answer the questions</b> (on the PDF's last page), tap{" "}
          <b className="text-ink">Reply with your answers</b> at the bottom of this page.
        </p>
      </InfoBox>

      <iframe
        src={COLLABORATIONS_PREVIEW_PDF}
        title="Collaborations preview (PDF)"
        className="hidden h-[80vh] min-h-[560px] w-full rounded-[11px] border border-[#DED7CB] bg-white md:block"
      />

      <div className="flex flex-wrap items-center gap-3">
        <a href={REPLY_HREF} className={primaryButtonClass}>
          Reply with your answers
        </a>
        <a href={COLLABORATIONS_PREVIEW_PDF} target="_blank" rel="noopener noreferrer" className={secondaryButtonClass}>
          Open the PDF
        </a>
        <p className="text-[12px] text-ink-muted">
          Opens your email with the questions filled in, addressed to {COLLABORATIONS_REPLY_TO}.
        </p>
      </div>
    </div>
  );
}
