import { cronJob } from "@/lib/cron";
import { emailConfigured, sendEmail } from "@/lib/email";
import { retentionWarningEmail } from "@/lib/emails/templates";
import {
  formatRetentionDate,
  isDueForRetentionDeletion,
  isDueForRetentionWarning,
  retentionDeleteDate,
} from "@/lib/retention";
import { privileged } from "@/lib/supabase/privileged";

// Daily at 03:00 UTC:
// 1. Emails a 30-day advance warning for closed cases approaching 24 months.
// 2. Deletes closed cases (and their Storage files in case-files) past 24 months.
export const dynamic = "force-dynamic";
export const maxDuration = 300;

export const GET = cronJob("data-retention", async () => {
  const admin = privileged();
  const now = new Date();

  // Only scan cases closed at least 22 months ago to keep queries small.
  const scanCutoff = new Date(now.getTime());
  scanCutoff.setUTCMonth(scanCutoff.getUTCMonth() - 22);

  const { data: candidates, error } = await admin
    .from("cases")
    .select("id, user_id, title, closed_at, retention_warned_at")
    .not("closed_at", "is", null)
    .lte("closed_at", scanCutoff.toISOString())
    .limit(200);

  if (error) throw new Error(`data-retention query failed: ${error.message}`);

  let warned = 0;
  let deleted = 0;
  let filesRemoved = 0;

  for (const row of candidates ?? []) {
    if (isDueForRetentionDeletion(row.closed_at, now)) {
      const { data: docs } = await admin
        .from("documents")
        .select("storage_path")
        .eq("case_id", row.id);
      const paths = (docs ?? []).map((d) => d.storage_path).filter(Boolean);
      if (paths.length) {
        await admin.storage.from("case-files").remove(paths);
        filesRemoved += paths.length;
      }
      const { error: delErr } = await admin.from("cases").delete().eq("id", row.id);
      if (!delErr) deleted += 1;
      continue;
    }

    if (isDueForRetentionWarning(row.closed_at, row.retention_warned_at, now) && emailConfigured()) {
      const { data: userRes } = await admin.auth.admin.getUserById(row.user_id);
      const email = userRes?.user?.email;
      const name = (userRes?.user?.user_metadata?.full_name as string | undefined) ?? null;
      if (email) {
        const deleteOn = formatRetentionDate(retentionDeleteDate(row.closed_at));
        const msg = retentionWarningEmail(name, row.title || "Closed case", deleteOn, row.id);
        const sent = await sendEmail(email, msg.subject, msg.text, msg.html);
        if (!sent.ok) continue;
        await admin
          .from("cases")
          .update({ retention_warned_at: now.toISOString() })
          .eq("id", row.id);
        warned += 1;
      }
    }
  }

  return { scanned: (candidates ?? []).length, warned, deleted, filesRemoved };
});
