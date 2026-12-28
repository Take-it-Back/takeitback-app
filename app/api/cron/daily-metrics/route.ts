import { cronJob, cronRpc } from "@/lib/cron";

// Daily at 01:30 UTC: recomputes the admin dashboard's daily numbers for the last three days.
export const dynamic = "force-dynamic";
export const GET = cronJob("daily-metrics", async () => {
  await cronRpc("cron_daily_metrics");
  const { privileged } = await import("@/lib/supabase/privileged");
  const { data } = await privileged().rpc("expire_complimentary_premium");
  return { comps_ended: data ?? 0 };
});
