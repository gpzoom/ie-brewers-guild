import type { Ref } from "react";
import {
  CanvasCard,
  CanvasHeading,
  IconTile,
  MailIcon,
  leadClass,
  primaryButtonClass,
} from "@/components/public-forms/PublicFormParts";
import {
  DUES_COUPON_CODE,
  DUES_LATER_NOTE,
  DUES_PROMO_CODE_LINE,
  DUES_PROMO_HEADLINE,
  MEMBERSHIP_DUES_URL,
} from "@/lib/join/dues";

/**
 * The Join form's "Application received" screen (free-registration promo,
 * owner 2026-12-10): no dues until Feb 1, 2027 with code FY26, then the steps
 * that follow — Zeffy, sign in, Guild approval, Draft, Publish.
 */
export function ApplicationReceivedCard({
  email,
  headingRef,
}: {
  email: string;
  headingRef?: Ref<HTMLSpanElement>;
}) {
  return (
    <CanvasCard className="gap-[18px]">
      <IconTile>
        <MailIcon />
      </IconTile>
      <div className="flex flex-col gap-[9px]" role="status">
        <CanvasHeading>
          <span ref={headingRef} tabIndex={-1} className="focus:outline-none">
            Application received
          </span>
        </CanvasHeading>
        <p className="flex flex-col gap-1 font-display text-[22px] leading-tight text-ink sm:text-[26px]">
          <strong className="font-bold">{DUES_PROMO_HEADLINE}</strong>
          <strong className="font-bold">{DUES_PROMO_CODE_LINE}</strong>
        </p>
        <p className={leadClass}>
          Next, register your membership on Zeffy, our payment platform. Enter code{" "}
          {DUES_COUPON_CODE} at checkout and you pay $0 today. {DUES_LATER_NOTE}
        </p>
      </div>
      <a href={MEMBERSHIP_DUES_URL} className={primaryButtonClass}>
        Register on Zeffy (free with code {DUES_COUPON_CODE})
      </a>
      <p className={leadClass}>
        When you're done, Zeffy brings you to our sign-in page. Sign in with{" "}
        <strong>{email.trim().toLowerCase()}</strong> to add your business details. We also emailed
        you these steps.
      </p>
      <p className={leadClass}>
        Once the Guild approves you, we'll email you. Your page starts in Draft mode: sign in,
        finish your profile and click <strong>Publish</strong> to go live.
      </p>
    </CanvasCard>
  );
}
