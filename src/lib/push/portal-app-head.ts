/**
 * The Member Portal's Home Screen app identity ("ISC Guild"): the manifest,
 * the iPhone icon and title. On every portal page and on sign-in when it
 * returns to the portal, so the Home Screen app keeps its name and icon.
 */
export const PORTAL_APP_LINKS = [
  { rel: "manifest", href: "/portal-app/manifest.webmanifest" },
  { rel: "apple-touch-icon", href: "/portal-app/apple-touch-icon.png" },
];
export const PORTAL_APP_META = [
  { name: "apple-mobile-web-app-title", content: "ISC Guild" },
  { name: "apple-mobile-web-app-capable", content: "yes" },
  { name: "mobile-web-app-capable", content: "yes" },
  { name: "theme-color", content: "#000000" },
];

/** Sign-in keeps the app identity only when it returns to the portal. */
export function signinWantsPortalApp(next: string | undefined): boolean {
  return typeof next === "string" && (next === "/portal" || next.startsWith("/portal/") || next.startsWith("/portal?"));
}
