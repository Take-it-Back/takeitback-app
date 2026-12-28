/** Vercel cron schedules, shown in Eastern time on System health. */
export const SCHEDULED_JOBS = [
  { id: "uptime", name: "Uptime check", schedule: "Every minute", manual: true },
  { id: "release-stuck-scans", name: "Release stuck scans", schedule: "Every 15 minutes", manual: true },
  { id: "daily-reminders", name: "Daily reminders", schedule: "2:30 PM ET", manual: false },
  { id: "daily-metrics", name: "Daily metrics", schedule: "9:30 PM ET", manual: true },
  { id: "data-retention", name: "Data retention", schedule: "11:00 PM ET", manual: false },
] as const;

export function nextRunLabel(job: string, from = new Date()): string {
  const next = new Date(from.getTime());
  if (job === "uptime") {
    next.setUTCSeconds(0, 0);
    next.setUTCMinutes(next.getUTCMinutes() + 1);
  } else if (job === "release-stuck-scans") {
    const add = 15 - (next.getUTCMinutes() % 15);
    next.setUTCSeconds(0, 0);
    next.setUTCMinutes(next.getUTCMinutes() + add);
  } else if (job === "daily-reminders") {
    next.setUTCHours(18, 30, 0, 0);
    if (next <= from) next.setUTCDate(next.getUTCDate() + 1);
  } else if (job === "daily-metrics") {
    next.setUTCHours(1, 30, 0, 0);
    if (next <= from) next.setUTCDate(next.getUTCDate() + 1);
  } else if (job === "data-retention") {
    next.setUTCHours(3, 0, 0, 0);
    if (next <= from) next.setUTCDate(next.getUTCDate() + 1);
  } else {
    return "See schedule";
  }
  return next.toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit", timeZone: "America/New_York" }) + " ET";
}
