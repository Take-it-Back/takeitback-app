"use server";

import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/supabase/server";
import { requireAdminRole } from "@/lib/adminRole";
import { isAdminLocalPreview } from "@/lib/adminPreview";
import { previewWriteBlocked } from "@/lib/adminAccess";
import { BILLING_WRITE_ROLES, validateBillingAction } from "@/lib/adminBilling";
import { stripe, stripeConfigured } from "@/lib/stripe";
import { sendEmail } from "@/lib/email";

async function adminClient(roles: Parameters<typeof requireAdminRole>[1]) {
  if (isAdminLocalPreview()) return { preview: true as const, supabase: null };
  const { supabase } = await requireUser();
  await requireAdminRole(supabase, roles);
  return { preview: false as const, supabase };
}

export async function runAdminBillingAction(formData: FormData): Promise<{ ok: boolean; message: string }> {
  const gate = await adminClient(BILLING_WRITE_ROLES);
  if (gate.preview) return previewWriteBlocked();
  const parsed = validateBillingAction({
    userId: String(formData.get("userId") || ""),
    action: String(formData.get("action") || ""),
    days: formData.get("days") ? Number(formData.get("days")) : null,
    reason: String(formData.get("reason") || ""),
  });
  if (!parsed.ok) return { ok: false, message: parsed.error };
  const stripeSubId = String(formData.get("stripeSubId") || "").trim() || null;
  const stripeCustomerId = String(formData.get("stripeCustomerId") || "").trim() || null;

  if (parsed.action === "cancel") {
    if (stripeSubId && stripeConfigured()) {
      try {
        await stripe().subscriptions.cancel(stripeSubId);
      } catch (err) {
        return { ok: false, message: err instanceof Error ? err.message : "Stripe cancel failed." };
      }
    }
    const { error } = await gate.supabase!.rpc("admin_billing_adjust", { p_user: parsed.userId, p_action: "cancel", p_days: null, p_reason: parsed.reason });
    if (error) return { ok: false, message: error.message };
    revalidatePath("/app/admin/users");
    revalidatePath("/app/admin/billing");
    return { ok: true, message: "Subscription canceled and recorded in the audit log." };
  }

  if (parsed.action === "refund") {
    if (!stripeConfigured()) return { ok: false, message: "Stripe is not configured, so refunds cannot be issued here." };
    if (!stripeCustomerId) return { ok: false, message: "This account has no Stripe customer on file." };
    try {
      const charges = await stripe().charges.list({ customer: stripeCustomerId, limit: 5 });
      const latest = charges.data.find((c) => c.paid && !c.refunded);
      if (!latest) return { ok: false, message: "No refundable paid Stripe charge found for this customer." };
      await stripe().refunds.create({ charge: latest.id, reason: "requested_by_customer" });
    } catch (err) {
      return { ok: false, message: err instanceof Error ? err.message : "Stripe refund failed." };
    }
    const { error } = await gate.supabase!.rpc("admin_billing_adjust", { p_user: parsed.userId, p_action: "log_refund", p_days: null, p_reason: parsed.reason });
    if (error) return { ok: false, message: error.message };
    revalidatePath("/app/admin/users");
    revalidatePath("/app/admin/billing");
    return { ok: true, message: "Latest Stripe charge refunded and recorded in the audit log." };
  }

  const { error } = await gate.supabase!.rpc("admin_billing_adjust", { p_user: parsed.userId, p_action: "extend", p_days: parsed.days, p_reason: parsed.reason });
  if (error) return { ok: false, message: error.message };
  revalidatePath("/app/admin/users");
  revalidatePath("/app/admin/billing");
  return { ok: true, message: `Extended Premium access by ${parsed.days} days and logged to the audit trail.` };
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
  const email = String(formData.get("email") || "").trim();
  const userId = String(formData.get("userId") || "");
  const reason = String(formData.get("reason") || "").trim();
  if (!email || reason.length < 3) return { ok: false, message: "Email and a short reason are required." };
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
  const p = {
    id: String(formData.get("id") || ""),
    title: String(formData.get("title") || ""),
    detail: String(formData.get("detail") || ""),
    lane: String(formData.get("lane") || "later"),
    priority: String(formData.get("priority") || "normal"),
    area: String(formData.get("area") || ""),
    blocked_reason: String(formData.get("blocked_reason") || ""),
    target_on: String(formData.get("target_on") || ""),
  };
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
  const { error } = await gate.supabase!.rpc("admin_announcement_save", {
    p: {
      id: String(formData.get("id") || ""),
      title: String(formData.get("title") || ""),
      body: String(formData.get("body") || ""),
      level: String(formData.get("level") || "info"),
      active: String(formData.get("active") || "1") === "1",
    },
  });
  if (error) return { ok: false, message: error.message };
  revalidatePath("/app/admin/communications");
  return { ok: true, message: "Announcement saved." };
}

export async function retrySend(formData: FormData): Promise<{ ok: boolean; message: string }> {
  const gate = await adminClient(["owner", "admin", "support"]);
  if (gate.preview) return previewWriteBlocked();
  const { error } = await gate.supabase!.rpc("admin_retry_send", { p_send: String(formData.get("sendId") || ""), p_reason: String(formData.get("reason") || "") });
  if (error) return { ok: false, message: error.message };
  revalidatePath("/app/admin/sends");
  return { ok: true, message: "Send marked pending and recorded in the audit log." };
}

export async function saveReviewNote(formData: FormData): Promise<{ ok: boolean; message: string }> {
  const gate = await adminClient(["owner", "admin", "support"]);
  if (gate.preview) return previewWriteBlocked();
  const body = String(formData.get("body") || "").trim();
  const action = String(formData.get("action") || "rules_review_note");
  if (body.length < 3) return { ok: false, message: "Write a short note first." };
  const { error } = await gate.supabase!.rpc("admin_log", { p_action: action, p_target_type: "setting", p_target_id: String(formData.get("target") || "review"), p_reason: body });
  if (error) return { ok: false, message: error.message };
  revalidatePath("/app/admin/rules");
  revalidatePath("/app/admin/compliance");
  return { ok: true, message: "Note saved to the audit log." };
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
  const to = String(formData.get("to") || "").trim();
  if (!to) return { ok: false, message: "Enter the address to send the test to." };
  const res = await sendEmail(to, "Take it Back admin test", "This is a test email from the Take it Back admin portal.");
  await gate.supabase!.rpc("admin_log", { p_action: "email_test", p_target_type: "email", p_target_id: to, p_reason: "Admin test send" });
  return res.ok ? { ok: true, message: "Test email sent." } : { ok: false, message: res.error || "Email is not configured." };
}
