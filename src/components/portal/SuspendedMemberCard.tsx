import { Link } from "@tanstack/react-router";
import {
  CanvasCard,
  CanvasHeading,
  cardLinkClass,
  leadClass,
} from "@/components/public-forms/PublicFormParts";

/**
 * A suspended member who signs in (owner, 2026-12-01): shown on /portal
 * instead of anything editable, until the Guild reinstates them. "Switch
 * business" only for someone linked to other businesses.
 */
export function SuspendedMemberCard({ canSwitchBusiness = false }: { canSwitchBusiness?: boolean }) {
  return (
    <CanvasCard>
      <div className="flex flex-col gap-[9px]" role="status">
        <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-ink-subtle">Member Portal</p>
        <CanvasHeading>Membership suspended</CanvasHeading>
        <p className={leadClass}>
          Your membership is suspended, so your member page isn't on the Guild's website right now. Please{" "}
          <Link to="/contact" className={cardLinkClass}>
            contact the Guild
          </Link>{" "}
          to reinstate it.
        </p>
      </div>
      {canSwitchBusiness && (
        <p className="text-[13px] leading-[1.55] text-ink-muted text-pretty">
          Working on another business?{" "}
          <Link to="/portal" search={{ switch: true }} className={cardLinkClass}>
            Switch business
          </Link>
        </p>
      )}
    </CanvasCard>
  );
}
