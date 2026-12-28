import { CATEGORY_INFO, STATUS_INFO } from "@/lib/rules";
import { PLATFORM_LABEL, STATUS_LABEL, topicLabel } from "@/lib/supportTopics";
import type { CaseStatus, Category } from "@/lib/types";

const ACTIONS: Record<string, string> = {
  billing_extend: "Extended Premium access",
  billing_cancel: "Canceled a plan",
  billing_log_refund: "Refunded a Stripe charge",
  billing_refund: "Refunded a Stripe charge",
  user_view: "Opened a user record",
  user_suspend: "Paused an account",
  user_unsuspend: "Restored an account",
  password_reset: "Sent a password reset",
  note_add: "Saved a note",
  case_view: "Opened a case",
  case_release_stuck: "Released a stuck scan",
  letter_view: "Opened letter text",
  roadmap_create: "Added a roadmap item",
  roadmap_update: "Updated a roadmap item",
  settings_save: "Changed an app setting",
  announcement_create: "Added an announcement",
  announcement_update: "Updated an announcement",
  agency_lead_update: "Updated an agency lead",
  email_test: "Sent a test email",
  send_retry: "Retried a mail or fax send",
  compliance_note: "Saved a compliance note",
  rules_review_note: "Saved a state rules review note",
  role_set: "Changed a team role",
  role_remove: "Removed a team member",
};

const AREAS: Record<string, string> = {
  analyze: "Scan",
  reply: "Reply read",
  letter: "Letter",
  billing: "Billing",
  email: "Email",
  support: "Support",
  cron: "Scheduled job",
};

const TARGETS: Record<string, string> = {
  user: "User",
  case: "Case",
  letter: "Letter",
  roadmap: "Roadmap item",
  setting: "Setting",
  announcement: "Announcement",
  agency_lead: "Agency lead",
  email: "Email",
  send: "Send",
};

const SEND_STATUS: Record<string, string> = {
  pending_payment: "Waiting for payment",
  paid: "Paid",
  sent: "Sent",
  failed: "Failed",
};

const SEND_METHOD: Record<string, string> = {
  mail: "Certified mail",
  fax: "Fax",
  email: "Email",
  print: "Printed",
};

const LETTER_STATUS: Record<string, string> = { draft: "Draft", sent: "Sent" };

const LANES: Record<string, string> = { now: "Now", next: "Next", later: "Later", done: "Done", declined: "Declined" };
const PRIORITY: Record<string, string> = { critical: "Critical", high: "High", normal: "Normal", low: "Low" };

const SETTINGS: Record<string, string> = {
  min_supported_version_ios: "Oldest iPhone app version still allowed",
  min_supported_version_android: "Oldest Android app version still allowed",
};

const LEAD_STAGE: Record<string, string> = {
  new: "New",
  contacted: "Contacted",
  quoted: "Quoted",
  won: "Won",
  lost: "Lost",
};

export const actionLabel = (action: string) => ACTIONS[action] || action.replace(/_/g, " ");
export const areaLabel = (area: string) => AREAS[area] || area.replace(/_/g, " ");
export const targetLabel = (type: string | null | undefined) => (type ? TARGETS[type] || type.replace(/_/g, " ") : "Record");
export const sendStatusLabel = (status: string) => SEND_STATUS[status] || status.replace(/_/g, " ");
export const sendMethodLabel = (method: string) => SEND_METHOD[method] || method.replace(/_/g, " ");
export const letterStatusLabel = (status: string) => LETTER_STATUS[status] || status;
export const laneLabel = (lane: string) => LANES[lane] || lane;
export const priorityLabel = (priority: string) => PRIORITY[priority] || priority;
export const settingLabel = (key: string) => SETTINGS[key] || key.replace(/_/g, " ");
export const leadStageLabel = (stage: string) => LEAD_STAGE[stage] || stage.replace(/_/g, " ");
export const fightLabel = (category: string) => CATEGORY_INFO[category as Category]?.label || category;
export const caseStatusLabel = (status: string) => STATUS_INFO[status as CaseStatus]?.label || status.replace(/_/g, " ");
export const supportStatusLabel = (status: string) => STATUS_LABEL[status] || status;
export const platformLabel = (platform: string) => PLATFORM_LABEL[platform] || platform;
export { topicLabel };

export function needsYouCount(b: { open_support?: number; needs_help?: number; stuck?: number; past_due?: number; privacy_open?: number } | null | undefined) {
  const support = b?.open_support ?? 0;
  const privacy = b?.privacy_open ?? 0;
  const privacyOnly = Math.max(0, privacy - support);
  return support + (b?.needs_help ?? 0) + (b?.stuck ?? 0) + (b?.past_due ?? 0) + privacyOnly;
}
