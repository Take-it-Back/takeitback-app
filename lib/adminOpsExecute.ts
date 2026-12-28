import "server-only";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { publishableKey, supabaseUrl } from "@/lib/supabase/keys";
import { privileged } from "@/lib/supabase/privileged";
import { stripe, stripeConfigured, periodEnd } from "@/lib/stripe";
import { sendEmail } from "@/lib/email";
import { emailPreviews } from "@/lib/emails/templates";
import { AUTH_EMAILS } from "@/lib/emails/auth";
import { notifyStaffReply, type TicketInfo } from "@/lib/support";
import { completeSend } from "@/lib/sendFlow";
import { cronRpc } from "@/lib/cron";
import { grantCasePass, revokeCasePass } from "@/lib/plan";
import { readLocalIntegrations } from "@/lib/integrationStatus";
import { isAdminOp, isManualJob, type AdminOpName } from "@/lib/adminOpsAllow";
import type { AdminRole } from "@/lib/adminRole";

export type AdminOpResult = { ok: boolean; message: string; data?: unknown };

const WRITE_BILLING: AdminRole[] = ["owner", "admin"];
const SUPPORT_WRITE: AdminRole[] = ["owner", "admin", "support"];
const JOB_WRITE: AdminRole[] = ["owner", "admin"];
const MAIL_WRITE: AdminRole[] = ["owner", "admin"];

function userClient(token: string) {
  return createClient(supabaseUrl(), publishableKey(), {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { headers: { Authorization: `Bearer ${token}` } },
  });
}

async function roleOf(sb: SupabaseClient): Promise<AdminRole | null> {
  const { data } = await sb.rpc("admin_whoami");
  const who = data as { role?: AdminRole | null } | null;
  return who?.role ?? null;
}

async function profileBilling(userId: string) {
  const { data } = await privileged()
    .from("profiles")
    .select("stripe_customer_id, stripe_subscription_id, billing_source, plan, plan_status, current_period_end")
    .eq("id", userId)
    .maybeSingle();
  return data;
}

export async function executeAdminOp(token: string, body: Record<string, unknown>): Promise<AdminOpResult> {
  const op = String(body.op || "");
  if (!isAdminOp(op)) return { ok: false, message: "That operation is not allowed." };
  const sb = userClient(token);
  const { data: auth, error: authErr } = await sb.auth.getUser(token);
  if (authErr || !auth.user) return { ok: false, message: "Sign in again." };
  const role = await roleOf(sb);
  if (!role) return { ok: false, message: "Admin access required." };

  try {
    return await run(op, role, auth.user.id, auth.user.email ?? null, sb, body);
  } catch (err) {
    return { ok: false, message: err instanceof Error ? err.message : "The operation failed." };
  }
}

async function run(
  op: AdminOpName,
  role: AdminRole,
  adminId: string,
  adminEmail: string | null,
  sb: SupabaseClient,
  body: Record<string, unknown>,
): Promise<AdminOpResult> {
  if (op === "status") return { ok: true, message: "Status checked.", data: readLocalIntegrations() };

  if (op === "billing_charges") {
    if (!WRITE_BILLING.includes(role) && role !== "support" && role !== "readonly") return { ok: false, message: "Your role cannot see charges." };
    const userId = String(body.userId || "");
    const prof = await profileBilling(userId);
    if (!prof?.stripe_customer_id || !stripeConfigured()) return { ok: true, message: "No Stripe charges.", data: [] };
    const charges = await stripe().charges.list({ customer: prof.stripe_customer_id, limit: 10 });
    return {
      ok: true,
      message: "Charges loaded.",
      data: charges.data.map((c) => ({
        id: c.id,
        amount: c.amount,
        created: c.created,
        paid: c.paid,
        refunded: c.refunded,
        description: c.description,
      })),
    };
  }

  if (op === "billing_cancel" || op === "billing_refund" || op === "billing_extend") {
    if (!WRITE_BILLING.includes(role)) return { ok: false, message: "Your role cannot change billing." };
    const userId = String(body.userId || "");
    const reason = String(body.reason || "").trim();
    if (reason.length < 3) return { ok: false, message: "Enter a short reason." };
    const prof = await profileBilling(userId);
    if (!prof) return { ok: false, message: "Account not found." };
    const source = prof.billing_source;
    if (source === "apple" || source === "google") {
      return { ok: false, message: source === "apple" ? "Apple handles this subscription. Cancel or refund it in the App Store." : "Google handles this subscription. Cancel or refund it in Google Play." };
    }

    if (op === "billing_cancel") {
      if (!prof.stripe_subscription_id || !stripeConfigured()) return { ok: false, message: "This account has no Stripe subscription to cancel." };
      const sub = await stripe().subscriptions.retrieve(prof.stripe_subscription_id);
      if (sub.customer !== prof.stripe_customer_id) return { ok: false, message: "That subscription does not belong to this account." };
      const immediate = body.mode === "immediate";
      if (immediate) {
        await stripe().subscriptions.cancel(prof.stripe_subscription_id);
        const { error } = await sb.rpc("admin_billing_adjust", { p_user: userId, p_action: "cancel", p_days: null, p_reason: reason });
        if (error) return { ok: false, message: error.message };
        return { ok: true, message: "Subscription canceled now and recorded in the audit log." };
      }
      await stripe().subscriptions.update(prof.stripe_subscription_id, { cancel_at_period_end: true });
      const { error } = await sb.rpc("admin_billing_note", { p_user: userId, p_action: "cancel_at_period_end", p_reason: reason });
      if (error) return { ok: false, message: error.message };
      return { ok: true, message: "Stripe will cancel at the end of the paid period. Premium stays until then." };
    }

    if (op === "billing_refund") {
      const chargeId = String(body.chargeId || "");
      const key = String(body.idempotencyKey || "");
      if (!chargeId || !key) return { ok: false, message: "Pick a charge and confirm the refund." };
      if (!prof.stripe_customer_id || !stripeConfigured()) return { ok: false, message: "Stripe is not ready for this refund." };
      const charge = await stripe().charges.retrieve(chargeId);
      if (charge.customer !== prof.stripe_customer_id) return { ok: false, message: "That charge does not belong to this account." };
      if (!charge.paid || charge.refunded) return { ok: false, message: "That charge cannot be refunded." };
      await stripe().refunds.create({ charge: chargeId, reason: "requested_by_customer" }, { idempotencyKey: key });
      const { error } = await sb.rpc("admin_billing_adjust", { p_user: userId, p_action: "log_refund", p_days: null, p_reason: reason });
      if (error) return { ok: false, message: error.message };
      return { ok: true, message: "Charge refunded and recorded in the audit log." };
    }

    const days = Number(body.days);
    if (!Number.isInteger(days) || days < 1 || days > 365) return { ok: false, message: "Extension must be between 1 and 365 days." };
    if (!prof.stripe_subscription_id || !stripeConfigured()) return { ok: false, message: "This account has no Stripe subscription to extend." };
    const sub = await stripe().subscriptions.retrieve(prof.stripe_subscription_id);
    if (sub.customer !== prof.stripe_customer_id) return { ok: false, message: "That subscription does not belong to this account." };
    const end = periodEnd(sub) ?? Math.floor(Date.now() / 1000);
    const trialEnd = Math.max(end, Math.floor(Date.now() / 1000)) + days * 86400;
    await stripe().subscriptions.update(prof.stripe_subscription_id, { trial_end: trialEnd, proration_behavior: "none" });
    const { error } = await sb.rpc("admin_billing_adjust", { p_user: userId, p_action: "extend", p_days: days, p_reason: reason });
    if (error) return { ok: false, message: "Stripe was extended, but the account record could not be updated." };
    return { ok: true, message: `Stripe subscription extended by ${days} days.` };
  }

  if (op === "support_reply_email") {
    if (!SUPPORT_WRITE.includes(role)) return { ok: false, message: "Your role cannot send support replies." };
    const messageId = String(body.messageId || "");
    const ticketId = String(body.ticketId || "");
    const admin = privileged();
    let message: { id: string; ticket_id: string; body: string; from_staff: boolean } | null = null;
    if (messageId) {
      const { data } = await admin.from("support_messages").select("id, ticket_id, body, from_staff").eq("id", messageId).maybeSingle();
      message = data;
    } else if (ticketId) {
      const { data } = await admin.from("support_messages").select("id, ticket_id, body, from_staff").eq("ticket_id", ticketId).eq("from_staff", true).order("created_at", { ascending: false }).limit(1).maybeSingle();
      message = data;
    }
    if (!message?.from_staff) return { ok: false, message: "Saved staff reply not found." };
    const { data: already } = await admin.from("support_reply_mail").select("message_id").eq("message_id", message.id).maybeSingle();
    if (already) return { ok: true, message: "Reply email already sent." };
    const { data: ticket } = await admin.from("support_tickets").select("id, number, email, name, subject, guest_token, user_id").eq("id", message.ticket_id).maybeSingle();
    if (!ticket) return { ok: false, message: "Ticket not found." };
    const info: TicketInfo = { id: ticket.id, number: ticket.number, email: ticket.email, name: ticket.name, subject: ticket.subject, token: ticket.guest_token, signed_in_owner: Boolean(ticket.user_id) };
    const sent = await notifyStaffReply(info, message.body);
    if (!sent.ok) return { ok: false, message: sent.error || "The reply email did not send." };
    await admin.from("support_reply_mail").insert({ message_id: message.id, ticket_id: ticket.id, provider_id: sent.id ?? null });
    return { ok: true, message: "Reply email sent." };
  }

  if (op === "test_email") {
    if (!MAIL_WRITE.includes(role)) return { ok: false, message: "Your role cannot send a test email." };
    if (!adminEmail) return { ok: false, message: "Your admin account has no email." };
    const key = String(body.template || "");
    const designed = emailPreviews().find((e) => e.key === key);
    const auth = AUTH_EMAILS.find((e) => e.key === key);
    if (!designed && !auth) return { ok: false, message: "Pick a template." };
    const subject = designed ? designed.email.subject : auth!.subject;
    const html = designed ? designed.email.html : auth!.html.replaceAll("{{ .ConfirmationURL }}", "https://app.takeitback.app/auth/callback").replaceAll("{{ .Token }}", "482913");
    const text = designed ? designed.email.text : subject;
    const res = await sendEmail(adminEmail, `[Test] ${subject}`, text, html);
    await sb.rpc("admin_log", { p_action: "email_test", p_target_type: "email", p_target_id: key, p_reason: "Admin test send" });
    return res.ok ? { ok: true, message: `Test email sent to ${adminEmail}.` } : { ok: false, message: res.error || "Email is not configured." };
  }

  if (op === "retry_send" || op === "refund_send") {
    if (!SUPPORT_WRITE.includes(role)) return { ok: false, message: "Your role cannot retry a send." };
    const sendId = String(body.sendId || "");
    const reason = String(body.reason || "").trim();
    if (reason.length < 3) return { ok: false, message: "Enter a short reason." };
    const admin = privileged();
    const { data: send } = await admin.from("sends").select("*").eq("id", sendId).maybeSingle();
    if (!send) return { ok: false, message: "Send not found." };
    if (op === "retry_send") {
      if (send.status !== "failed") return { ok: false, message: "Only a failed send can be retried." };
      if (!send.stripe_session) return { ok: false, message: "This send was never paid." };
      const { data: claimed } = await admin.from("sends").update({ status: "paid", error: null, updated_at: new Date().toISOString() }).eq("id", sendId).eq("status", "failed").select("id").maybeSingle();
      if (!claimed) return { ok: false, message: "This send is already being retried." };
      const result = await completeSend(admin, sendId);
      await sb.rpc("admin_log", { p_action: "send_retry", p_target_type: "send", p_target_id: sendId, p_reason: reason });
      return result.ok ? { ok: true, message: "Send retried. The confirmation went to the person who paid." } : { ok: false, message: result.error || "Retry failed." };
    }
    if (send.status !== "failed" && send.status !== "paid") return { ok: false, message: "Only an unsent paid send can be refunded." };
    if (!send.stripe_session || !stripeConfigured()) return { ok: false, message: "No Stripe payment on this send." };
    const session = await stripe().checkout.sessions.retrieve(send.stripe_session);
    const pi = typeof session.payment_intent === "string" ? session.payment_intent : session.payment_intent?.id;
    if (!pi) return { ok: false, message: "Payment not found." };
    await stripe().refunds.create({ payment_intent: pi }, { idempotencyKey: `send-refund-${sendId}` });
    await admin.from("sends").update({ status: "failed", error: "Refunded by admin", updated_at: new Date().toISOString() }).eq("id", sendId);
    await sb.rpc("admin_log", { p_action: "send_refund", p_target_type: "send", p_target_id: sendId, p_reason: reason });
    return { ok: true, message: "Send payment refunded." };
  }

  if (op === "rerun_job") {
    if (!JOB_WRITE.includes(role)) return { ok: false, message: "Your role cannot rerun jobs." };
    const job = String(body.job || "");
    if (!isManualJob(job)) return { ok: false, message: "That job cannot be run by hand." };
    try {
      let detail: Record<string, unknown> = {};
      if (job === "release-stuck-scans") detail = { released: await cronRpc<number>("cron_release_stuck_scans") };
      else if (job === "daily-metrics") await cronRpc("cron_daily_metrics");
      else await cronRpc("cron_uptime_tick");
      await privileged().rpc("job_run_write", { p_job: job, p_source: "admin", p_ok: true, p_detail: detail, p_error: null });
      await sb.rpc("admin_log", { p_action: "job_rerun", p_target_type: "job", p_target_id: job, p_reason: String(body.reason || "Run now") });
      return { ok: true, message: `${job} finished.` };
    } catch (err) {
      const message = err instanceof Error ? err.message : "Job failed";
      await privileged().rpc("job_run_write", { p_job: job, p_source: "admin", p_ok: false, p_detail: null, p_error: message });
      return { ok: false, message };
    }
  }

  if (op === "grant_case_pass" || op === "revoke_case_pass") {
    if (!WRITE_BILLING.includes(role)) return { ok: false, message: "Your role cannot change case passes." };
    const reason = String(body.reason || "").trim();
    if (reason.length < 3) return { ok: false, message: "Enter a short reason." };
    if (op === "grant_case_pass") {
      const userId = String(body.userId || "");
      const caseId = String(body.caseId || "");
      if (!userId || !caseId) return { ok: false, message: "Pick a person and a case." };
      await grantCasePass(sb, { userId, caseId, ref: `admin-${caseId}-${Date.now()}`, source: "stripe", amount: 0 });
      await sb.rpc("admin_log", { p_action: "case_pass_grant", p_target_type: "case", p_target_id: caseId, p_reason: reason });
      return { ok: true, message: "Case pass granted." };
    }
    const ref = String(body.ref || "");
    if (!ref) return { ok: false, message: "Case pass reference missing." };
    await revokeCasePass(sb, ref);
    await sb.rpc("admin_log", { p_action: "case_pass_revoke", p_target_type: "case_pass", p_target_id: ref, p_reason: reason });
    return { ok: true, message: "Case pass revoked." };
  }

  void adminId;
  return { ok: false, message: "That operation is not allowed." };
}
