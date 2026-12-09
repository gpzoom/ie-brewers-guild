import { Link, createFileRoute, redirect, useRouter } from "@tanstack/react-router";
import { PORTAL_APP_LINKS, PORTAL_APP_META } from "@/lib/push/portal-app-head";
import { useState } from "react";
import {
  choosePortalMember,
  getPortalState,
  type PortalState,
} from "@/lib/portal/portal-session.server";
import { signOutEverything } from "@/lib/auth/sign-out.server";
import { ChooseList } from "@/components/portal/ChooseList";
import { SuspendedMemberCard } from "@/components/portal/SuspendedMemberCard";
import { InactiveApplicationCard } from "@/components/join/InactiveApplicationCard";
import { firstPortalSection } from "@/lib/portal/portal-sections";
import {
  BrandBar,
  CanvasCard,
  CanvasHeading,
  cardLinkClass,
  leadClass,
  secondaryButtonClass,
} from "@/components/public-forms/PublicFormParts";

type PortalSearch = { switch?: boolean };

function validatePortalSearch(search: Record<string, unknown>): PortalSearch {
  return search.switch === true || search.switch === 1 || search.switch === "1"
    ? { switch: true }
    : {};
}

/**
 * /portal: the Member Portal's front door (docs/member-profiles.md, "Getting
 * in" and "Wizard or portal: one rule"). getPortalState does all the
 * deciding server-side -- sign-in check, invite acceptance, which business,
 * wizard or portal. While setup is incomplete it sends the member into the
 * setup wizard at the first of steps 1-2 that isn't done; once it's
 * complete, into the portal at their first section (Basics & hours, or
 * Photos for a Photos & events editor). An applicant (Join the Guild)
 * goes to /join/finish instead. What's left to show here is "Choose a
 * business", "No business is linked to this sign-in" and, for a declined
 * applicant, "Your application isn't active".
 */
export const Route = createFileRoute("/portal/")({
  // Never reuse a previous visit's data: every member shares these URLs, so a
  // cached copy could show one member's profile while editing another.
  staleTime: 0,
  gcTime: 0,
  validateSearch: validatePortalSearch,
  loaderDeps: ({ search }) => ({ forceChoose: search.switch === true }),
  loader: async ({ deps }) => {
    const state = await getPortalState({ data: { forceChoose: deps.forceChoose } });
    if (state.kind === "ready") {
      // Join the Guild: an applicant finishes on /join/finish; a declined
      // applicant sees the "isn't active" card here.
      if (state.destination.kind === "join-finish") {
        throw redirect({ href: "/join/finish" });
      }
      if (state.destination.kind === "inactive") {
        return { kind: "inactive" as const, canSwitchBusiness: state.canSwitchBusiness };
      }
      if (state.destination.kind === "suspended") {
        return { kind: "suspended" as const, canSwitchBusiness: state.canSwitchBusiness };
      }
      if (state.destination.kind === "wizard") {
        throw redirect({ to: "/portal/setup/$step", params: { step: state.destination.step } });
      }
      throw redirect({
        to: "/portal/$section",
        params: { section: firstPortalSection(state.role) },
      });
    }
    return state;
  },
  head: () => ({
    meta: [{ title: "Member Portal — Inland Southern California Brewers Guild" }, ...PORTAL_APP_META],
    links: PORTAL_APP_LINKS,
  }),
  component: PortalPage,
});

const eyebrowClass = "text-[11px] font-semibold uppercase tracking-[0.14em] text-ink-subtle";

function PortalPage() {
  const state = Route.useLoaderData();
  return (
    <div className="min-h-screen bg-bg pb-10 font-sans">
      <div className="mx-auto w-full max-w-[480px]">
        <BrandBar linkHome />
        <div className="mx-2.5 sm:mx-0 sm:mt-6">
          {state.kind === "choose" && <ChooseCard entries={state.entries} />}
          {state.kind === "no-member" && <NoMemberCard email={state.email} />}
          {state.kind === "inactive" && <InactiveApplicationCard canSwitchBusiness={state.canSwitchBusiness} />}
          {state.kind === "suspended" && <SuspendedMemberCard canSwitchBusiness={state.canSwitchBusiness} />}
        </div>
      </div>
    </div>
  );
}

function ChooseCard({
  entries,
}: {
  entries: Extract<PortalState, { kind: "choose" }>["entries"];
}) {
  const router = useRouter();
  const [pending, setPending] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const choose = async (memberId: string) => {
    setPending(memberId);
    setError(null);
    try {
      await choosePortalMember({ data: { memberId } });
      await router.navigate({ to: "/portal", search: {} });
      await router.invalidate();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't open that business.");
    } finally {
      setPending(null);
    }
  };

  return (
    <CanvasCard>
      <div className="flex flex-col gap-[9px]">
        <p className={eyebrowClass}>Member Portal</p>
        <CanvasHeading>Choose a business</CanvasHeading>
        <p className={leadClass}>
          Your sign-in is linked to more than one business. Which one are you working on?
        </p>
      </div>

      <ChooseList entries={entries} busyId={pending} onChoose={choose} />

      {error && (
        <p role="alert" className="text-[13px] text-danger">
          {error}
        </p>
      )}

      <p className="text-[13px] leading-[1.55] text-ink-muted text-pretty">
        You can switch businesses later from the portal.
      </p>
    </CanvasCard>
  );
}

function NoMemberCard({ email }: { email: string | null }) {
  const [signingOut, setSigningOut] = useState(false);

  const signOut = async () => {
    setSigningOut(true);
    try {
      await signOutEverything();
    } finally {
      window.location.href = "/signin?next=%2Fportal";
    }
  };

  return (
    <CanvasCard>
      <div className="flex flex-col gap-[9px]">
        <p className={eyebrowClass}>Member Portal</p>
        <CanvasHeading>No business is linked to this sign-in</CanvasHeading>
        <p className={leadClass}>
          {email ? (
            <>
              You're signed in as{" "}
              <strong className="font-semibold text-ink break-all">{email}</strong>, but that
              address isn't linked to a member business yet.
            </>
          ) : (
            "Your sign-in isn't linked to a member business yet."
          )}{" "}
          If you were invited, make sure you used the address the invitation was sent to.
        </p>
      </div>

      <div className="flex flex-col gap-2.5">
        <button
          type="button"
          onClick={signOut}
          disabled={signingOut}
          className={secondaryButtonClass}
        >
          {signingOut ? "Signing out…" : "Sign in with a different email"}
        </button>
        <p className="text-[13px] leading-[1.55] text-ink-muted text-pretty">
          Think this is a mistake?{" "}
          <Link to="/contact" className={cardLinkClass}>
            Get in touch with the Guild
          </Link>{" "}
          and we'll sort it out.
        </p>
      </div>
    </CanvasCard>
  );
}
