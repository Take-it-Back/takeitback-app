/**
 * Automatic data retention policy for Take it back.
 * Closed cases and their uploaded files are kept for 24 months after closure.
 * Users receive a warning email 30 days before scheduled deletion so they can
 * download a copy or reopen the case.
 */

export const CLOSED_CASE_RETENTION_MONTHS = 24;
export const RETENTION_WARNING_DAYS = 30;
const DAY_MS = 24 * 60 * 60 * 1000;

/** Returns the UTC date when a closed case becomes eligible for automatic deletion. */
export function retentionDeleteDate(closedAt: string | Date): Date {
  const base = closedAt instanceof Date ? new Date(closedAt.getTime()) : new Date(closedAt);
  const out = new Date(base.getTime());
  out.setUTCMonth(out.getUTCMonth() + CLOSED_CASE_RETENTION_MONTHS);
  return out;
}

/** True when a closed case has reached or passed the 24-month retention cutoff. */
export function isDueForRetentionDeletion(closedAt: string | Date | null | undefined, now = new Date()): boolean {
  if (!closedAt) return false;
  return now.getTime() >= retentionDeleteDate(closedAt).getTime();
}

/** True when a closed case is within 30 days of automatic deletion and has not yet been warned. */
export function isDueForRetentionWarning(
  closedAt: string | Date | null | undefined,
  retentionWarnedAt: string | Date | null | undefined,
  now = new Date(),
): boolean {
  if (!closedAt || retentionWarnedAt) return false;
  const deleteAt = retentionDeleteDate(closedAt).getTime();
  const warnAt = deleteAt - RETENTION_WARNING_DAYS * DAY_MS;
  const t = now.getTime();
  return t >= warnAt && t < deleteAt;
}

/** Formats a UTC date as e.g. "January 24, 2027" for user-facing retention emails. */
export function formatRetentionDate(d: Date): string {
  return d.toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric", timeZone: "UTC" });
}
