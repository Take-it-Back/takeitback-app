"use server";

import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/supabase/server";
import { requireAdminRole } from "@/lib/adminRole";
import { isAdminLocalPreview } from "@/lib/adminPreview";
import { previewWriteBlocked } from "@/lib/adminAccess";
import { BILLING_WRITE_ROLES, validateBillingAction } from "@/lib/adminBilling";
import { runAdminOp } from "@/lib/adminOps";

async function adminClient(roles: Parameters<typeof requireAdminRole>[1]) {
  if (isAdminLocalPreview()) return { preview: true as const, supabase: null, userId: "" };
  const { supabase, user } = await requireUser();
  await requireAdminRole(supabase, roles);
  return { preview: false as const, supabase, userId: user.id };
}

export async function runAdminBillingAction(formData: FormData): Promise<{ ok: boolean; message: string }> {
  const gate = await adminClient(BILLING_WRITE_ROLES);
  if (gate.preview) return previewWriteBlocked();
  const action = String(formData.get("action") || "");
  const parsed = validateBillingAction({
    userId: String(formData.get("userId") || ""),
    action: action === "cancel_now" || action === "cancel_period" ? "cancel" : action,
    days: formData.get("days") ? Number(formData.get("days")) : null,
    reason: String(formData.get("reason") || ""),
  });
  if (!parsed.ok) return { ok: false, message: parsed.error };
  if (action === "cancel_period" || action === "cancel_now") {
    const result = await runAdminOp({ op: "billing_cancel", userId: parsed.userId, mode: action === "cancel_now" ? "immediate" : "period_end", reason: parsed.reason });
    revalidatePath("/app/admin/users");
    revalidatePath("/app/admin/billing");
    return result;
  }
  if (action === "refund") {
    const result = await runAdminOp({
      op: "billing_refund",
      userId: parsed.userId,
      chargeId: String(formData.get("chargeId") || ""),
      idempotencyKey: String(formData.get("idempotencyKey") || `refund-${parsed.userId}-${formData.get("chargeId")}`),
      reason: parsed.reason,
    });
    revalidatePath("/app/admin/users");
    revalidatePath("/app/admin/billing");
    return result;
  }
  const result = await runAdminOp({ op: "billing_extend", userId: parsed.userId, days: parsed.days, reason: parsed.reason });
  revalidatePath("/app/admin/users");
  revalidatePath("/app/admin/billing");
  return result;
}

export async function addAdminNote(formData: FormData): Promise<{ ok: boolean; message: string }> {
  const gate = await adminClient(["owner", "admin", "support"]);
  if (gate.preview) return previewWriteBlocked();
  const body = String(formData.get("body") || "");
  const userId = String(formData.get("userId") || "") || null;
  const caseId = String(formData.get("caseId") || "") || null;
  const { error } = await gate.supabase!.rpc("admin_note_add", { p_user: userId, p_case: caseId, p_body: body });
  if (error) return { ok: false, message: error.message };
  revalidatePath("/app/admin/users");
  revalidatePath("/app/admin/cases");
  return { ok: true, message: "Note saved." };
}

export async function suspendUser(formData: FormData): Promise<{ ok: boolean; message: string }> {
  const gate = await adminClient(["owner", "admin"]);
  if (gate.preview) return previewWriteBlocked();
  const { error } = await gate.supabase!.rpc("admin_user_suspend", {
    p_user: String(formData.get("userId") || ""),
    p_suspend: String(formData.get("suspend") || "") === "1",
    p_reason: String(formData.get("reason") || ""),
  });
  if (error) return { ok: false, message: error.message };
  revalidatePath("/app/admin/users");
  return { ok: true, message: "Account status updated." };
}

export async function sendPasswordReset(formData: FormData): Promise<{ ok: boolean; message: string }> {
  const gate = await adminClient(["owner", "admin", "support"]);
  if (gate.preview) return previewWriteBlocked();
  const userId = String(formData.get("userId") || "");
  const reason = String(formData.get("reason") || "").trim();
  if (!userId || reason.length < 3) return { ok: false, message: "A short reason is required." };
  const detail = await gate.supabase!.rpc("admin_user_detail", { p_user: userId });
  const email = (detail.data as { user?: { email?: string | null } } | null)?.user?.email;
  if (!email) return { ok: false, message: "Could not look up that account's email." };
  const { error } = await gate.supabase!.auth.resetPasswordForEmail(email);
  if (error) return { ok: false, message: "Could not send the reset email." };
  await gate.supabase!.rpc("admin_log", { p_action: "password_reset", p_target_type: "user", p_target_id: userId, p_reason: reason });
  return { ok: true, message: "Password reset email sent." };
}

export async function releaseStuckCase(formData: FormData): Promise<{ ok: boolean; message: string }> {
  const gate = await adminClient(["owner", "admin", "support"]);
  if (gate.preview) return previewWriteBlocked();
  const { error } = await gate.supabase!.rpc("admin_release_stuck", { p_case: String(formData.get("caseId") || ""), p_reason: String(formData.get("reason") || "") });
  if (error) return { ok: false, message: error.message };
  revalidatePath("/app/admin/cases");
  revalidatePath("/app/admin/health");
  return { ok: true, message: "Scan released. The person can continue the case." };
}

export async function saveRoadmapItem(formData: FormData): Promise<{ ok: boolean; message: string }> {
  const gate = await adminClient(["owner", "admin"]);
  if (gate.preview) return previewWriteBlocked();
  const p: Record<string, string> = {
    title: String(formData.get("title") || ""),
    detail: String(formData.get("detail") || ""),
    lane: String(formData.get("lane") || "later"),
    priority: String(formData.get("priority") || "normal"),
    area: String(formData.get("area") || ""),
    blocked_reason: String(formData.get("blocked_reason") || ""),
    target_on: String(formData.get("target_on") || ""),
    declined_reason: String(formData.get("declined_reason") || ""),
  };
  const id = String(formData.get("id") || "");
  if (id) p.id = id;
  const { error } = await gate.supabase!.rpc("admin_roadmap_save", { p });
  if (error) return { ok: false, message: error.message };
  revalidatePath("/app/admin/roadmap");
  return { ok: true, message: "Roadmap item saved." };
}

export async function saveAppSetting(formData: FormData): Promise<{ ok: boolean; message: string }> {
  const gate = await adminClient(["owner", "admin"]);
  if (gate.preview) return previewWriteBlocked();
  const { error } = await gate.supabase!.rpc("admin_settings_save", {
    p_key: String(formData.get("key") || ""),
    p_value: String(formData.get("value") || ""),
    p_reason: String(formData.get("reason") || ""),
  });
  if (error) return { ok: false, message: error.message };
  revalidatePath("/app/admin/settings");
  return { ok: true, message: "Setting saved." };
}

export async function saveAnnouncement(formData: FormData): Promise<{ ok: boolean; message: string }> {
  const gate = await adminClient(["owner", "admin", "marketing"]);
  if (gate.preview) return previewWriteBlocked();
  const active = String(formData.get("active") || "") === "1";
  if (active && String(formData.get("confirmCustomers") || "") !== "1") {
    return { ok: false, message: "Confirm that customers will see this announcement." };
  }
  const { error } = await gate.supabase!.rpc("admin_announcement_save", {
    p: {
      id: String(formData.get("id") || ""),
      title: String(formData.get("title") || ""),
      body: String(formData.get("body") || ""),
      level: String(formData.get("level") || "info"),
      active,
    },
  });
  if (error) return { ok: false, message: error.message };
  revalidatePath("/app/admin/communications");
  revalidatePath("/app");
  return { ok: true, message: active ? "Announcement saved. Customers will see it in the app." : "Announcement saved and turned off." };
}

export async function retrySend(formData: FormData): Promise<{ ok: boolean; message: string }> {
  const gate = await adminClient(["owner", "admin", "support"]);
  if (gate.preview) return previewWriteBlocked();
  const result = await runAdminOp({ op: "retry_send", sendId: String(formData.get("sendId") || ""), reason: String(formData.get("reason") || "") });
  revalidatePath("/app/admin/sends");
  return result;
}

export async function refundSend(formData: FormData): Promise<{ ok: boolean; message: string }> {
  const gate = await adminClient(["owner", "admin", "support"]);
  if (gate.preview) return previewWriteBlocked();
  const result = await runAdminOp({ op: "refund_send", sendId: String(formData.get("sendId") || ""), reason: String(formData.get("reason") || "") });
  revalidatePath("/app/admin/sends");
  return result;
}

export async function saveReviewNote(formData: FormData): Promise<{ ok: boolean; message: string }> {
  const gate = await adminClient(["owner", "admin", "support"]);
  if (gate.preview) return previewWriteBlocked();
  const body = String(formData.get("body") || "").trim();
  const action = String(formData.get("action") || "");
  if (action !== "rules_review_note" && action !== "compliance_note") return { ok: false, message: "Unknown note kind." };
  if (body.length < 3) return { ok: false, message: "Write a short note first." };
  const { error } = await gate.supabase!.rpc("admin_log", { p_action: action, p_target_type: "setting", p_target_id: String(formData.get("target") || "review"), p_reason: body });
  if (error) return { ok: false, message: error.message };
  revalidatePath("/app/admin/rules");
  revalidatePath("/app/admin/compliance");
  return { ok: true, message: "Note saved." };
}

export async function updateAgencyLead(formData: FormData): Promise<{ ok: boolean; message: string }> {
  const gate = await adminClient(["owner", "admin", "marketing"]);
  if (gate.preview) return previewWriteBlocked();
  const { error } = await gate.supabase!.rpc("admin_agency_lead_update", {
    p_id: String(formData.get("id") || ""),
    p_stage: String(formData.get("stage") || ""),
    p_notes: String(formData.get("notes") || ""),
    p_reason: String(formData.get("reason") || ""),
  });
  if (error) return { ok: false, message: error.message };
  revalidatePath("/app/admin/settings");
  return { ok: true, message: "Lead updated." };
}

export async function sendAdminTestEmail(formData: FormData): Promise<{ ok: boolean; message: string }> {
  const gate = await adminClient(["owner", "admin"]);
  if (gate.preview) return previewWriteBlocked();
  return runAdminOp({ op: "test_email", template: String(formData.get("template") || "") });
}

export async function rerunJob(formData: FormData): Promise<{ ok: boolean; message: string }> {
  const gate = await adminClient(["owner", "admin"]);
  if (gate.preview) return previewWriteBlocked();
  const result = await runAdminOp({ op: "rerun_job", job: String(formData.get("job") || ""), reason: String(formData.get("reason") || "Run now") });
  revalidatePath("/app/admin/health");
  return result;
}

export async function messageCaseOwner(formData: FormData): Promise<{ ok: boolean; message: string }> {
  const gate = await adminClient(["owner", "admin", "support"]);
  if (gate.preview) return previewWriteBlocked();
  const { data, error } = await gate.supabase!.rpc("admin_open_case_ticket", {
    p_case: String(formData.get("caseId") || ""),
    p_subject: String(formData.get("subject") || ""),
    p_body: String(formData.get("body") || ""),
  });
  if (error || !data) return { ok: false, message: error?.message || "Could not open the support request." };
  const ticket = data as { id: string };
  const sent = await runAdminOp({ op: "support_reply_email", ticketId: ticket.id });
  revalidatePath("/app/admin/cases");
  revalidatePath("/app/admin/support");
  return sent.ok ? { ok: true, message: "Message sent. A support request is open for this case." } : { ok: false, message: "The request was saved, but the email did not send." };
}

export async function grantCasePassAction(formData: FormData): Promise<{ ok: boolean; message: string }> {
  const gate = await adminClient(["owner", "admin"]);
  if (gate.preview) return previewWriteBlocked();
  const result = await runAdminOp({ op: "grant_case_pass", userId: String(formData.get("userId") || ""), caseId: String(formData.get("caseId") || ""), reason: String(formData.get("reason") || "") });
  revalidatePath("/app/admin/billing");
  return result;
}

export async function revokeCasePassAction(formData: FormData): Promise<{ ok: boolean; message: string }> {
  const gate = await adminClient(["owner", "admin"]);
  if (gate.preview) return previewWriteBlocked();
  const result = await runAdminOp({ op: "revoke_case_pass", ref: String(formData.get("ref") || ""), reason: String(formData.get("reason") || "") });
  revalidatePath("/app/admin/billing");
  return result;
}
