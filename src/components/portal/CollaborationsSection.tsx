import { InfoBox, primaryButtonClass } from "@/components/admin/basics/ui";

/** The member preview sent in the Collaborations Broadcast (docs/collaborations/). */
export const COLLABORATIONS_PREVIEW_PDF = "/collaborations-preview.pdf";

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
          <b className="text-ink">To answer the questions,</b> reply to the Guild's email about Collaborations.
          The questions are on the last page.
        </p>
      </InfoBox>

      <iframe
        src={COLLABORATIONS_PREVIEW_PDF}
        title="Collaborations preview (PDF)"
        className="hidden h-[80vh] min-h-[560px] w-full rounded-[11px] border border-[#DED7CB] bg-white md:block"
      />
    </div>
  );
}
