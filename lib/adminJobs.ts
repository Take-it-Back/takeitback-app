/** Vercel cron schedules, shown in Eastern time on System health. */
export const SCHEDULED_JOBS = [
  { id: "uptime", name: "Uptime check", utcHour: null, utcMinute: null, everyMinutes: 1, manual: true },
  { id: "release-stuck-scans", name: "Release stuck scans", utcHour: null, utcMinute: null, everyMinutes: 15, manual: true },
  { id: "daily-reminders", name: "Daily reminders", utcHour: 18, utcMinute: 30, everyMinutes: null, manual: false },
  { id: "daily-metrics", name: "Daily metrics", utcHour: 1, utcMinute: 30, everyMinutes: null, manual: true },
  { id: "data-retention", name: "Data retention", utcHour: 3, utcMinute: 0, everyMinutes: null, manual: false },
] as const;

const ET = "America/New_York";

function etTime(date: Date) {
  return date.toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit", timeZone: ET }) + " ET";
}

export function scheduleLabel(job: (typeof SCHEDULED_JOBS)[number], from = new Date()): string {
  if (job.everyMinutes === 1) return "Every minute";
  if (job.everyMinutes) return `Every ${job.everyMinutes} minutes`;
  const stamp = new Date(Date.UTC(from.getUTCFullYear(), from.getUTCMonth(), from.getUTCDate(), job.utcHour ?? 0, job.utcMinute ?? 0));
  return stamp.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", timeZone: ET }) + " ET";
}

export function nextRunLabel(jobId: string, from = new Date()): string {
  const job = SCHEDULED_JOBS.find((j) => j.id === jobId);
  if (!job) return "See schedule";
  const next = new Date(from.getTime());
  if (job.everyMinutes) {
    const add = job.everyMinutes - (next.getUTCMinutes() % job.everyMinutes || job.everyMinutes);
    next.setUTCSeconds(0, 0);
    next.setUTCMinutes(next.getUTCMinutes() + (next.getUTCMinutes() % job.everyMinutes === 0 && next.getUTCSeconds() === 0 && from.getUTCSeconds() === 0 ? job.everyMinutes : add));
    if (job.everyMinutes === 1) {
      next.setTime(from.getTime());
      next.setUTCSeconds(0, 0);
      next.setUTCMinutes(next.getUTCMinutes() + 1);
    }
  } else {
    next.setUTCHours(job.utcHour ?? 0, job.utcMinute ?? 0, 0, 0);
    if (next <= from) next.setUTCDate(next.getUTCDate() + 1);
  }
  return etTime(next);
}

export function jobName(id: string) {
  return SCHEDULED_JOBS.find((j) => j.id === id)?.name || id;
}

const PG_NAMES: Record<string, string> = {
  "takeitback-daily-metrics": "Daily metrics (database)",
  "takeitback-daily-reminders": "Daily reminders (database)",
};

export function pgCronLabel(name: string) {
  return PG_NAMES[name] || name.replace(/^takeitback-/, "").replace(/-/g, " ");
}

export function pgScheduleLabel(schedule: string) {
  const parts = schedule.trim().split(/\s+/);
  if (parts.length !== 5) return schedule;
  const [min, hour, , , dow] = parts;
  if (min === "*" && hour === "*") return "Every minute";
  if (min.startsWith("*/") && hour === "*") return `Every ${min.slice(2)} minutes`;
  if (/^\d+$/.test(min) && /^\d+$/.test(hour) && dow === "*") {
    const stamp = new Date(Date.UTC(2026, 0, 15, Number(hour), Number(min)));
    return `Daily at ${stamp.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", timeZone: ET })} ET`;
  }
  return schedule;
}
