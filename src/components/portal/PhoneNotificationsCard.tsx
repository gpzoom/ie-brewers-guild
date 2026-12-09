import { useEffect, useState } from "react";
import { ShareIcon } from "@/components/portal/ShareIcon";
import { getPushSetup, removePushSubscription, savePushSubscription } from "@/lib/push/push-subscribe.server";
import {
  currentSubscription,
  detectSetupKind,
  subscribeThisDevice,
  thisDeviceLabel,
  unsubscribeThisDevice,
} from "@/lib/push/push-browser";
import type { PushSetupKind } from "@/lib/push/push-setup";

/**
 * "Phone notifications" at the top of Notifications (spec 2026-12-09): turn
 * Guild alerts on for this device, or the Home Screen steps an iPhone needs
 * first (wording tested in the 2026-12-09 trial). Read-only while a Guild
 * admin edits as the member. Renders only after mount (it reads the browser).
 */

type State =
  | { kind: "loading" }
  | { kind: "hidden" }
  | { kind: "read-only"; devices: number }
  | { kind: "setup"; setup: PushSetupKind; on: boolean; devices: number; publicKey: string | null };

const buttonClass =
  "inline-flex h-11 items-center justify-center rounded-[10px] bg-brand px-5 text-[14px] font-semibold text-white transition-colors hover:bg-brand-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60";
const quietButtonClass =
  "inline-flex h-11 items-center justify-center rounded-[10px] border border-canvas-border bg-white px-5 text-[14px] font-medium text-ink transition-colors hover:bg-canvas-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand disabled:cursor-not-allowed disabled:opacity-60";

function HomeScreenSteps({ browser }: { browser: "safari" | "chrome" | "other" }) {
  if (browser === "other") {
    return (
      <p>
        Open this page in <strong>Safari</strong> or <strong>Chrome</strong> to add it to your Home Screen.
        Copy the address from the address bar and paste it into one of them.
      </p>
    );
  }
  const name = browser === "chrome" ? "Chrome" : "Safari";
  return (
    <ol className="list-decimal space-y-1 pl-5">
      <li>
        In {name}, find the address bar at the very top of the screen (on some iPhones it's at the bottom).
        Tap the <strong>Share</strong> button{" "}
        {browser === "chrome" ? "at the right end of the address bar" : "there"}. It looks like this:
        <ShareIcon />
        <span className="block text-[13px] text-ink-muted">
          {browser === "chrome" ? (
            <>
              Don't see it? Tap the <strong>…</strong> button at the bottom right of the screen, then{" "}
              <strong>Share</strong>.
            </>
          ) : (
            <>
              Don't see it? Tap the address bar or the <strong>…</strong> button first, and it will appear.
            </>
          )}
        </span>
      </li>
      <li>
        Scroll down and tap <strong>Add to Home Screen</strong>, then <strong>Add</strong>.
      </li>
      <li>
        Open <strong>ISC Guild</strong> from your Home Screen and sign in with the <strong>code</strong> from the
        sign-in email.
      </li>
    </ol>
  );
}

export function PhoneNotificationsCard({ surface }: { surface: "portal" | "admin" }) {
  const [state, setState] = useState<State>({ kind: "loading" });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function refresh() {
    const setup = await getPushSetup({ data: { surface } });
    if (setup.readOnly) {
      setState({ kind: "read-only", devices: setup.myDevices.length });
      return;
    }
    if (!setup.publicKey) {
      setState({ kind: "hidden" });
      return;
    }
    const kind = detectSetupKind();
    const sub = kind === "turn-on" ? await currentSubscription() : null;
    setState({ kind: "setup", setup: kind, on: !!sub, devices: setup.myDevices.length, publicKey: setup.publicKey });
  }

  useEffect(() => {
    refresh().catch((e) => {
      console.error("PhoneNotificationsCard", e);
      setState({ kind: "hidden" });
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [surface]);

  async function turnOn(publicKey: string) {
    setBusy(true);
    setError(null);
    try {
      const subscription = await subscribeThisDevice(publicKey);
      if (!subscription) {
        setState((s) => (s.kind === "setup" ? { ...s, setup: "blocked" } : s));
        return;
      }
      await savePushSubscription({ data: { subscription, label: thisDeviceLabel() } });
      await refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't turn on notifications. Try again.");
    } finally {
      setBusy(false);
    }
  }

  async function turnOff() {
    setBusy(true);
    setError(null);
    try {
      const endpoint = await unsubscribeThisDevice();
      if (endpoint) await removePushSubscription({ data: { endpoint } });
      await refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't turn off notifications. Try again.");
    } finally {
      setBusy(false);
    }
  }

  if (state.kind === "loading" || state.kind === "hidden") return null;

  return (
    <section
      aria-labelledby="phone-notifications-heading"
      className="flex flex-col gap-3 rounded-[12px] border border-canvas-border bg-white px-[18px] py-[15px] text-[14px] leading-normal text-ink"
    >
      <h2 id="phone-notifications-heading" className="text-[15px] font-semibold text-ink">
        Phone notifications
      </h2>

      {state.kind === "read-only" ? (
        <>
          <p>
            {state.devices === 0
              ? "No devices have phone notifications on for this business."
              : `Phone notifications are on for ${state.devices} ${state.devices === 1 ? "device" : "devices"} on this team.`}
          </p>
          <p className="text-[13px] text-ink-muted">Only the member can turn this on.</p>
        </>
      ) : (
        <SetupBody
          state={state}
          busy={busy}
          onTurnOn={() => state.publicKey && turnOn(state.publicKey)}
          onTurnOff={turnOff}
        />
      )}

      {error && (
        <p role="alert" className="text-[13px] text-[#B42318]">
          {error}
        </p>
      )}
    </section>
  );
}

function SetupBody({
  state,
  busy,
  onTurnOn,
  onTurnOff,
}: {
  state: Extract<State, { kind: "setup" }>;
  busy: boolean;
  onTurnOn: () => void;
  onTurnOff: () => void;
}) {
  const others =
    state.devices > 1 ? <p className="text-[13px] text-ink-muted">On for {state.devices} of your devices.</p> : null;

  switch (state.setup) {
    case "turn-on":
      return state.on ? (
        <>
          <p>Notifications are on for this device.</p>
          {others}
          <div>
            <button type="button" className={quietButtonClass} disabled={busy} onClick={onTurnOff}>
              Turn off on this device
            </button>
          </div>
        </>
      ) : (
        <>
          <p>Get Guild meeting reminders and news on this device, even when the portal is closed.</p>
          {state.devices > 0 && (
            <p className="text-[13px] text-ink-muted">
              On for {state.devices} of your other {state.devices === 1 ? "device" : "devices"}.
            </p>
          )}
          <div>
            <button type="button" className={buttonClass} disabled={busy} onClick={onTurnOn}>
              {busy ? "Turning on…" : "Turn on notifications"}
            </button>
          </div>
        </>
      );
    case "ios-safari":
    case "ios-chrome":
    case "ios-other":
      return (
        <>
          <p>
            To get Guild alerts on your iPhone, first add the Member Portal to your Home Screen:
          </p>
          <HomeScreenSteps
            browser={state.setup === "ios-chrome" ? "chrome" : state.setup === "ios-other" ? "other" : "safari"}
          />
          <p className="text-[13px] text-ink-muted">
            Then come back to Notifications there and tap <strong>Turn on notifications</strong>.
          </p>
          {state.devices > 0 && (
            <p className="text-[13px] text-ink-muted">
              On for {state.devices} of your other {state.devices === 1 ? "device" : "devices"}.
            </p>
          )}
        </>
      );
    case "blocked":
      return (
        <p>
          Notifications are blocked for this site in your browser or phone settings. Allow them there, then come
          back to this page.
        </p>
      );
    default:
      return <p>This browser can't get phone notifications. Try Chrome or Safari on your phone.</p>;
  }
}
