/** Named operations the app deployment will run for a signed-in admin. */
export const ADMIN_OPS = [
  "status",
  "billing_charges",
  "billing_cancel",
  "billing_refund",
  "billing_extend",
  "support_reply_email",
  "test_email",
  "retry_send",
  "refund_send",
  "rerun_job",
  "grant_case_pass",
  "revoke_case_pass",
  "password_reset",
  "billing_comp_end",
  "billing_live",
] as const;

export type AdminOpName = (typeof ADMIN_OPS)[number];

export function isAdminOp(value: string): value is AdminOpName {
  return (ADMIN_OPS as readonly string[]).includes(value);
}

export const MANUAL_JOBS = ["release-stuck-scans", "daily-metrics", "uptime"] as const;
export type ManualJob = (typeof MANUAL_JOBS)[number];

export function isManualJob(value: string): value is ManualJob {
  return (MANUAL_JOBS as readonly string[]).includes(value);
}
