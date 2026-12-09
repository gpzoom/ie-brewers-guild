import { useEffect, useState } from "react";
import { createFileRoute, notFound } from "@tanstack/react-router";
import { primaryButtonClass } from "@/components/public-forms/PublicFormParts";
import { getPushTestConfig, sendTestPush } from "@/lib/push-test/push-test.server";

/**
 * THROWAWAY push-notification trial (owner, 2026-12-09). Staging only: on the
 * live site this page doesn't exist. Remove this file, src/lib/push-test,
 * public/push-test*, and the /push-test entries in age-gate.ts and vite.config.ts.
 */
export const Route = createFileRoute("/push-test")({
  loader: async () => {
    const config = await getPushTestConfig();
    if (!config.enabled) throw notFound();
    return config;
  },
  head: () => ({
    meta: [
      { title: "Push test — ISC Brewers Guild" },
      { name: "robots", content: "noindex" },
      { name: "apple-mobile-web-app-title", content: "Guild Test" },
      { name: "theme-color", content: "#000000" },
    ],
    links: [
      { rel: "manifest", href: "/push-test/manifest.webmanifest" },
      { rel: "apple-touch-icon", href: "/tap-card/apple-touch-icon.png" },
    ],
  }),
  component: PushTestPage,
});

type Phase =
  | { kind: "checking" }
  | { kind: "unsupported" }
  | { kind: "iphone-home-screen" }
  | { kind: "ready" }
  | { kind: "blocked" }
  | { kind: "on"; subscription: PushSubscriptionJSON };

function urlBase64ToUint8Array(base64: string): Uint8Array {
  const padded = (base64 + "=".repeat((4 - (base64.length % 4)) % 4)).replace(/-/g, "+").replace(/_/g, "/");
  const raw = atob(padded);
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
}

function isIphone(): boolean {
  return /iPhone|iPad|iPod/.test(navigator.userAgent);
}

function isStandalone(): boolean {
  return (
    window.matchMedia("(display-mode: standalone)").matches ||
    (navigator as unknown as { standalone?: boolean }).standalone === true
  );
}

async function registration(): Promise<ServiceWorkerRegistration> {
  await navigator.serviceWorker.register("/push-test-sw.js", { scope: "/push-test" });
  return navigator.serviceWorker.ready;
}

function PushTestPage() {
  const { publicKey } = Route.useLoaderData();
  const [phase, setPhase] = useState<Phase>({ kind: "checking" });
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    (async () => {
      const supported = "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
      if (!supported) {
        setPhase(isIphone() && !isStandalone() ? { kind: "iphone-home-screen" } : { kind: "unsupported" });
        return;
      }
      if (isIphone() && !isStandalone()) {
        setPhase({ kind: "iphone-home-screen" });
        return;
      }
      if (Notification.permission === "denied") {
        setPhase({ kind: "blocked" });
        return;
      }
      const reg = await registration();
      const existing = await reg.pushManager.getSubscription();
      setPhase(existing ? { kind: "on", subscription: existing.toJSON() } : { kind: "ready" });
    })().catch((e) => {
      setMessage(String(e));
      setPhase({ kind: "unsupported" });
    });
  }, []);

  async function turnOn() {
    setBusy(true);
    setMessage(null);
    try {
      const permission = await Notification.requestPermission();
      if (permission !== "granted") {
        setPhase({ kind: "blocked" });
        return;
      }
      const reg = await registration();
      const sub = await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(publicKey) as BufferSource,
      });
      setPhase({ kind: "on", subscription: sub.toJSON() });
    } catch (e) {
      setMessage(`Couldn't turn on notifications: ${String(e)}`);
    } finally {
      setBusy(false);
    }
  }

  async function send(delaySeconds: number) {
    if (phase.kind !== "on") return;
    setBusy(true);
    setMessage(delaySeconds ? `Sending in ${delaySeconds} seconds. Lock your phone now.` : "Sending…");
    try {
      const result = await sendTestPush({ data: { subscription: phase.subscription, delaySeconds } });
      setMessage(result.ok ? "Sent. It should appear in a few seconds." : result.error);
    } catch (e) {
      setMessage(`Couldn't send: ${String(e)}`);
    } finally {
      setBusy(false);
    }
  }

  async function turnOff() {
    const reg = await registration();
    const sub = await reg.pushManager.getSubscription();
    await sub?.unsubscribe();
    setPhase({ kind: "ready" });
    setMessage("Notifications are off for this device.");
  }

  return (
    <main className="mx-auto max-w-xl px-4 py-10 space-y-5">
      <h1 className="text-2xl font-semibold">Push notification test</h1>
      <p className="text-sm text-muted-foreground">
        Staging only. This sends a test notification to this device and nobody else.
      </p>

      {phase.kind === "checking" && <p>Checking this device…</p>}

      {phase.kind === "iphone-home-screen" && (
        <div className="space-y-3">
          <p>
            <strong>On iPhone, add this page to your Home Screen first.</strong> Apple only allows website
            notifications from the Home Screen.
          </p>
          <ol className="list-decimal pl-5 space-y-1">
            <li>In Safari, tap the Share button (the square with an arrow pointing up).</li>
            <li>Scroll down and tap <strong>Add to Home Screen</strong>, then <strong>Add</strong>.</li>
            <li>Close Safari and open <strong>Guild Test</strong> from your Home Screen.</li>
          </ol>
          <p className="text-sm text-muted-foreground">Needs iOS 16.4 or newer.</p>
        </div>
      )}

      {phase.kind === "unsupported" && <p>This browser doesn't support website notifications.</p>}

      {phase.kind === "blocked" && (
        <p>
          Notifications are blocked for this site. Turn them back on in your phone's or browser's settings,
          then reload this page.
        </p>
      )}

      {phase.kind === "ready" && (
        <button type="button" className={primaryButtonClass} disabled={busy} onClick={turnOn}>
          Turn on notifications
        </button>
      )}

      {phase.kind === "on" && (
        <div className="space-y-3">
          <p>Notifications are on for this device.</p>
          <div className="flex flex-wrap gap-3">
            <button type="button" className={primaryButtonClass} disabled={busy} onClick={() => send(0)}>
              Send a test now
            </button>
            <button type="button" className={primaryButtonClass} disabled={busy} onClick={() => send(10)}>
              Send in 10 seconds
            </button>
          </div>
          <button type="button" className="text-sm underline" disabled={busy} onClick={turnOff}>
            Turn off notifications on this device
          </button>
        </div>
      )}

      {message && <p role="status">{message}</p>}
    </main>
  );
}
