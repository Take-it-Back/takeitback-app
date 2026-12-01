import { cronJob, cronRpc } from "@/lib/cron";

// Every minute: records the last round of uptime checks and starts the next (the checks themselves run in the database).
export const dynamic = "force-dynamic";
export const GET = cronJob("uptime", async () => {
  await cronRpc("cron_uptime_tick");
  return {};
});
