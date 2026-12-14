import { cronJob, cronRpc } from "@/lib/cron";

// Every 15 minutes: scans stuck "reading" for over 15 minutes go back to the person with a note.
export const dynamic = "force-dynamic";
export const GET = cronJob("release-stuck-scans", async () => ({ released: await cronRpc<number>("cron_release_stuck_scans") }));
