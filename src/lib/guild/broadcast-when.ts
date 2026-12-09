/** When a scheduled broadcast may go: at least 2 minutes and at most 60 days ahead. */
export const SCHEDULE_MIN_MS = 2 * 60 * 1000;
export const SCHEDULE_MAX_MS = 60 * 24 * 60 * 60 * 1000;

/** null = send now. Otherwise the ISO time, or a plain-words refusal. */
export function parseScheduledFor(value: unknown, now: Date): string | null {
  if (value === undefined || value === null || value === "") return null;
  const t = typeof value === "string" ? Date.parse(value) : NaN;
  if (!Number.isFinite(t) || t < now.getTime() + SCHEDULE_MIN_MS) {
    throw new Error("Pick a time at least a few minutes from now.");
  }
  if (t > now.getTime() + SCHEDULE_MAX_MS) throw new Error("Pick a time within the next 60 days.");
  return new Date(t).toISOString();
}
