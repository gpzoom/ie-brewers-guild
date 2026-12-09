/**
 * Which "turn on phone notifications" steps a device needs, its label, and
 * checking a browser's subscription. Pure, shared by the portal card and the
 * server (wording tested in the 2026-12-09 trial on the owner's iPhone).
 */

export type PushSetupKind =
  | "turn-on" // can subscribe here (Android, computer, or iPhone Home Screen app)
  | "ios-safari"
  | "ios-chrome"
  | "ios-other" // iPhone/iPad in a browser: Home Screen steps
  | "blocked"
  | "unsupported";

/** iPhone/iPad, including an iPad (or desktop-mode iPhone) reporting "Macintosh" with a touch screen. */
function isIos(userAgent: string, maxTouchPoints: number): boolean {
  if (/iPhone|iPad|iPod/.test(userAgent)) return true;
  return /Macintosh/.test(userAgent) && maxTouchPoints > 1;
}

export function pushSetupKind(i: {
  userAgent: string;
  maxTouchPoints: number;
  standalone: boolean;
  supportsPush: boolean;
  permission: "default" | "granted" | "denied";
}): PushSetupKind {
  if (i.permission === "denied") return "blocked";
  const ios = isIos(i.userAgent, i.maxTouchPoints);
  if (i.supportsPush && (!ios || i.standalone)) return "turn-on";
  if (ios && !i.standalone) {
    if (/CriOS/.test(i.userAgent)) return "ios-chrome";
    if (/FxiOS|EdgiOS|GSA\//.test(i.userAgent)) return "ios-other";
    return "ios-safari";
  }
  return "unsupported";
}

/** e.g. "iPhone · Chrome", so a member can tell their devices apart. */
export function deviceLabel(userAgent: string, maxTouchPoints: number): string {
  const ua = userAgent;
  let device = "Computer";
  if (/iPhone|iPod/.test(ua)) device = "iPhone";
  else if (/iPad/.test(ua) || (/Macintosh/.test(ua) && maxTouchPoints > 1)) device = "iPad";
  else if (/Android/.test(ua)) device = "Android";
  else if (/Windows/.test(ua)) device = "Windows";
  else if (/Macintosh/.test(ua)) device = "Mac";
  else if (/Linux|CrOS/.test(ua)) device = "Computer";

  let browser = "Browser";
  if (/CriOS/.test(ua)) browser = "Chrome";
  else if (/FxiOS|Firefox\//.test(ua)) browser = "Firefox";
  else if (/EdgiOS|Edg\//.test(ua)) browser = "Edge";
  else if (/SamsungBrowser/.test(ua)) browser = "Samsung Internet";
  else if (/GSA\//.test(ua)) browser = "Google";
  else if (/Chrome\//.test(ua)) browser = "Chrome";
  else if (/Safari\//.test(ua)) browser = "Safari";
  return `${device} · ${browser}`;
}

/** Browser push services only (the Worker never fetches arbitrary URLs). */
export const PUSH_HOSTS: RegExp[] = [
  /^fcm\.googleapis\.com$/,
  /^web\.push\.apple\.com$/,
  /\.push\.services\.mozilla\.com$/,
  /\.notify\.windows\.com$/,
];

export function parseSubscription(raw: unknown): { endpoint: string; p256dh: string; auth: string } | null {
  const s = raw as { endpoint?: unknown; keys?: { p256dh?: unknown; auth?: unknown } } | null;
  if (!s || typeof s.endpoint !== "string") return null;
  const p256dh = s.keys?.p256dh;
  const auth = s.keys?.auth;
  if (typeof p256dh !== "string" || !p256dh || typeof auth !== "string" || !auth) return null;
  let url: URL;
  try {
    url = new URL(s.endpoint);
  } catch {
    return null;
  }
  if (url.protocol !== "https:" || !PUSH_HOSTS.some((h) => h.test(url.hostname))) return null;
  return { endpoint: s.endpoint, p256dh, auth };
}
