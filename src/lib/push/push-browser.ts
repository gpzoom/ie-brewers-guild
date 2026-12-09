/**
 * Browser-side helpers for phone notifications (client only; every function
 * is called after mount). The service worker is /portal-sw.js, scope /portal.
 */
import { deviceLabel, pushSetupKind, type PushSetupKind } from "@/lib/push/push-setup";

const SW_URL = "/portal-sw.js";
const SW_SCOPE = "/portal";
export const BANNER_DISMISSED_KEY = "iscbg-push-banner-dismissed";

function supportsPush(): boolean {
  return "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
}

function isStandalone(): boolean {
  return (
    window.matchMedia("(display-mode: standalone)").matches ||
    (navigator as unknown as { standalone?: boolean }).standalone === true
  );
}

export function detectSetupKind(): PushSetupKind {
  return pushSetupKind({
    userAgent: navigator.userAgent,
    maxTouchPoints: navigator.maxTouchPoints ?? 0,
    standalone: isStandalone(),
    supportsPush: supportsPush(),
    permission: "Notification" in window ? Notification.permission : "default",
  });
}

export function thisDeviceLabel(): string {
  return deviceLabel(navigator.userAgent, navigator.maxTouchPoints ?? 0);
}

function urlBase64ToUint8Array(base64: string): Uint8Array {
  const padded = (base64 + "=".repeat((4 - (base64.length % 4)) % 4)).replace(/-/g, "+").replace(/_/g, "/");
  const raw = atob(padded);
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
}

/** This device's current subscription, without registering anything. */
export async function currentSubscription(): Promise<PushSubscription | null> {
  if (!supportsPush()) return null;
  const reg = await navigator.serviceWorker.getRegistration(SW_SCOPE);
  return (await reg?.pushManager.getSubscription()) ?? null;
}

/** Asks permission, registers the worker and subscribes. null = permission refused. */
export async function subscribeThisDevice(publicKey: string): Promise<PushSubscriptionJSON | null> {
  const permission = await Notification.requestPermission();
  if (permission !== "granted") return null;
  await navigator.serviceWorker.register(SW_URL, { scope: SW_SCOPE });
  const reg = await navigator.serviceWorker.ready;
  const existing = await reg.pushManager.getSubscription();
  const sub =
    existing ??
    (await reg.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: urlBase64ToUint8Array(publicKey) as BufferSource,
    }));
  return sub.toJSON();
}

/** Unsubscribes this device; returns the endpoint it had (for the server), or null. */
export async function unsubscribeThisDevice(): Promise<string | null> {
  const sub = await currentSubscription();
  if (!sub) return null;
  const endpoint = sub.endpoint;
  await sub.unsubscribe();
  return endpoint;
}
