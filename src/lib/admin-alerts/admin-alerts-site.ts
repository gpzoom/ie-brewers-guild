import { siteRole } from "@/lib/events/guest-stop-send";

/** Admin activity alerts run on the live site only (staging shares the database). */
export function adminAlertsShouldRun(siteOrigin: string | undefined): boolean {
  const role = siteRole(siteOrigin);
  return role !== null && role.staging === false;
}

/** Parses ADMIN_ALERT_USER_IDS: comma-separated, trimmed, blanks dropped. */
export function alertRecipients(raw: string | undefined): string[] {
  return (raw ?? "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
}
