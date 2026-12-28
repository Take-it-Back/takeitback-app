import "server-only";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { publishableKey, supabaseUrl } from "@/lib/supabase/keys";
import { privileged } from "@/lib/supabase/privileged";
import { stripe, stripeConfigured, periodEnd } from "@/lib/stripe";
import { sendEmail } from "@/lib/email";
import { emailPreviews } from "@/lib/emails/templates";
import { AUTH_EMAILS } from "@/lib/emails/auth";
import { fillAuthTemplate } from "@/lib/authPreview";
import { notifyStaffReply, type TicketInfo } from "@/lib/support";
import { completeSend } from "@/lib/sendFlow";
import { methodConfigured, type SendMethod } from "@/lib/send";
import { canRefundSend, canRetrySend } from "@/lib/sendGuards";
import { cronRpc } from "@/lib/cron";
import { grantCasePass, revokeCasePass } from "@/lib/plan";
import { readLocalIntegrations } from "@/lib/integrationStatus";
import { isAdminOp, isManualJob, type AdminOpName } from "@/lib/adminOpsAllow";
import { jobName } from "@/lib/adminJobs";
import type { AdminRole } from "@/lib/adminRole";
import type Stripe from "stripe";

export type AdminOpResult = { ok: boolean; message: string; data?: unknown };

const WRITE_BILLING: AdminRole[] = ["owner", "admin"];
const SUPPORT_WRITE: AdminRole[] = ["owner", "admin", "support"];
const JOB_WRITE: AdminRole[] = ["owner", "admin"];
const MAIL_WRITE: AdminRole[] = ["owner", "admin"];
const LIVE = new Set(["active", "trialing", "past_due", "unpaid"]);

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

async function liveSubscription(prof: { stripe_subscription_id: string | null; stripe_customer_id: string | null }): Promise<Stripe.Subscription | null> {
  if (!prof.stripe_subscription_id) return null;
  if (!stripeConfigured()) throw new Error("Stripe could not be checked, so billing was not changed.");
  const sub = await stripe().subscriptions.retrieve(prof.stripe_subscription_id);
  if (prof.stripe_customer_id && sub.customer !== prof.stripe_customer_id) return null;
  return LIVE.has(sub.status) ? sub : null;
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
    return await run(op, role, auth.user.email ?? null, sb, body);
  } catch (err) {
    return { ok: false, message: err instanceof Error ? err.message : "The operation failed." };
  }
}

async function run(op: AdminOpName, role: AdminRole, adminEmail: string | null, sb: SupabaseClient, body: Record<string, unknown>): Promise<AdminOpResult> {
  if (op === "status") return { ok: true, message: "Status checked.", data: readLocalIntegrations() };

  if (op === "billing_live") {
    if (!WRITE_BILLING.includes(role) && role !== "support" && role !== "readonly") return { ok: false, message: "Your role cannot see billing." };
    const prof = await profileBilling(String(body.userId || ""));
    if (!prof) return { ok: false, message: "Account not found." };
    const sub = await liveSubscription(prof);
    return { ok: true, message: "Subscription checked.", data: { live: Boolean(sub) } };
  }

  if (op === "billing_charges") {
    if (!WRITE_BILLING.includes(role) && role !== "support" && role !== "readonly") return { ok: false, message: "Your role cannot see charges." };
    const prof = await profileBilling(String(body.userId || ""));
    if (!prof?.stripe_customer_id || !stripeConfigured()) return { ok: true, message: "No Stripe charges.", data: [] };
    const charges = await stripe().charges.list({ customer: prof.stripe_customer_id, limit: 10 });
    return { ok: true, message: "Charges loaded.", data: charges.data.map((c) => ({ id: c.id, amount: c.amount, created: c.created, paid: c.paid, refunded: c.refunded })) };
  }

  if (op === "billing_cancel" || op === "billing_refund" || op === "billing_extend" || op === "billing_comp_end") {
    if (!WRITE_BILLING.includes(role)) return { ok: false, message: "Your role cannot change billing." };
    const userId = String(body.userId || "");
    const reason = String(body.reason || "").trim();
    if (reason.length < 3) return { ok: false, message: "Enter a short reason." };
    const prof = await profileBilling(userId);
    if (!prof) return { ok: false, message: "Account not found." };
    if (prof.billing_source === "apple" || prof.billing_source === "google") {
      return { ok: false, message: prof.billing_source === "apple" ? "Apple handles this subscription. Cancel or refund it in the App Store." : "Google handles this subscription. Cancel or refund it in Google Play." };
    }

    if (op === "billing_comp_end") {
      const { error } = await sb.rpc("admin_comp_premium", { p_user: userId, p_days: 1, p_reason: reason, p_end: true });
      if (error) return { ok: false, message: error.message };
      return { ok: true, message: "Complimentary Premium ended." };
    }

    if (op === "billing_extend") {
      const days = Number(body.days);
      if (!Number.isInteger(days) || days < 1 || days > 365) return { ok: false, message: "Extension must be between 1 and 365 days." };
      const sub = await liveSubscription(prof);
      if (!sub) {
        const { error } = await sb.rpc("admin_comp_premium", { p_user: userId, p_days: days, p_reason: reason, p_end: false });
        if (error) return { ok: false, message: error.message };
        return { ok: true, message: `Complimentary Premium granted for ${days} days.` };
      }
      const end = periodEnd(sub) ?? Math.floor(Date.now() / 1000);
      const trialEnd = Math.max(end, Math.floor(Date.now() / 1000)) + days * 86400;
      const updated = await stripe().subscriptions.update(sub.id, { trial_end: trialEnd, proration_behavior: "none" });
      const newEnd = periodEnd(updated) ?? trialEnd;
      const { error } = await sb.rpc("admin_store_stripe_period", {
        p_user: userId,
        p_period_end: new Date(newEnd * 1000).toISOString(),
        p_status: updated.status,
        p_reason: reason,
      });
      if (error) return { ok: false, message: "Stripe already extended this subscription, but the account record could not be updated." };
      return { ok: true, message: `Stripe subscription extended by ${days} days.` };
    }

    if (op === "billing_cancel") {
      const sub = await liveSubscription(prof);
      if (!sub) return { ok: false, message: "This account has no live Stripe subscription to cancel." };
      if (body.mode === "immediate") {
        await stripe().subscriptions.cancel(sub.id);
        const { error } = await sb.rpc("admin_billing_adjust", { p_user: userId, p_action: "cancel", p_days: null, p_reason: reason });
        if (error) return { ok: false, message: "Stripe already canceled this subscription, but the account record could not be updated." };
        return { ok: true, message: "Subscription canceled now and recorded in the audit log." };
      }
      await stripe().subscriptions.update(sub.id, { cancel_at_period_end: true });
      const { error } = await sb.rpc("admin_billing_note", { p_user: userId, p_action: "cancel_at_period_end", p_reason: reason });
      if (error) return { ok: false, message: "Stripe already set this subscription to cancel at period end, but the audit row could not be saved." };
      return { ok: true, message: "Stripe will cancel at the end of the paid period. Premium stays until then." };
    }

    const chargeId = String(body.chargeId || "");
    if (!chargeId) return { ok: false, message: "Pick a charge." };
    if (!prof.stripe_customer_id || !stripeConfigured()) return { ok: false, message: "Stripe is not ready for this refund." };
    const charge = await stripe().charges.retrieve(chargeId);
    if (charge.customer !== prof.stripe_customer_id) return { ok: false, message: "That charge does not belong to this account." };
    if (!charge.paid || charge.refunded) return { ok: false, message: "That charge cannot be refunded." };
    const refund = await stripe().refunds.create({ charge: chargeId, reason: "requested_by_customer" }, { idempotencyKey: `refund-${chargeId}` });
    const { error } = await sb.rpc("admin_log", {
      p_action: "billing_refund",
      p_target_type: "user",
      p_target_id: userId,
      p_after: { charge_id: chargeId, refund_id: refund.id, amount: refund.amount },
      p_reason: reason,
    });
    if (error) return { ok: false, message: "Stripe already refunded this charge, but the audit row could not be saved." };
    return { ok: true, message: "Charge refunded and recorded in the audit log." };
  }

  if (op === "password_reset") {
    if (!SUPPORT_WRITE.includes(role)) return { ok: false, message: "Your role cannot send a password reset." };
    const userId = String(body.userId || "");
    const reason = String(body.reason || "").trim();
    if (reason.length < 3) return { ok: false, message: "Enter a short reason." };
    const { data: userData } = await privileged().auth.admin.getUserById(userId);
    const email = userData.user?.email;
    if (!email) return { ok: false, message: "Could not look up that account's email." };
    const { data: linkData, error: linkErr } = await privileged().auth.admin.generateLink({ type: "recovery", email });
    const hash = linkData?.properties?.hashed_token;
    if (linkErr || !hash) return { ok: false, message: "Could not create the reset link." };
    const link = `https://app.takeitback.app/auth/callback?token_hash=${encodeURIComponent(hash)}&type=recovery&next=/app/you%3Freset%3D1`;
    const template = AUTH_EMAILS.find((e) => e.key === "reset-password");
    if (!template) return { ok: false, message: "Reset template missing." };
    const html = fillAuthTemplate(template.html, link);
    const sent = await sendEmail(email, template.subject, `Reset your password: ${link}`, html);
    if (!sent.ok) return { ok: false, message: sent.error || "The reset email did not send." };
    await sb.rpc("admin_log", { p_action: "password_reset", p_target_type: "user", p_target_id: userId, p_reason: reason });
    return { ok: true, message: "Password reset email sent." };
  }

  if (op === "support_reply_email") {
    if (!SUPPORT_WRITE.includes(role)) return { ok: false, message: "Your role cannot send support replies." };
    const messageId = String(body.messageId || "");
    const ticketId = String(body.ticketId || "");
    const admin = privileged();
    let message: { id: string; ticket_id: string; body: string; from_staff: boolean; created_at: string } | null = null;
    if (messageId) {
      const { data } = await admin.from("support_messages").select("id, ticket_id, body, from_staff, created_at").eq("id", messageId).maybeSingle();
      message = data;
    } else if (ticketId) {
      const { data } = await admin.from("support_messages").select("id, ticket_id, body, from_staff, created_at").eq("ticket_id", ticketId).eq("from_staff", true).order("created_at", { ascending: false }).limit(1).maybeSingle();
      message = data;
    }
    if (!message?.from_staff) return { ok: false, message: "Saved staff reply not found." };
    if (Date.now() - new Date(message.created_at).getTime() > 60 * 60 * 1000) return { ok: false, message: "That reply is more than an hour old, so the email was not sent again." };
    const { error: claimErr } = await admin.from("support_reply_mail").insert({ message_id: message.id, ticket_id: message.ticket_id });
    if (claimErr?.code === "23505") return { ok: true, message: "Reply email already sent." };
    if (claimErr) return { ok: false, message: "The reply email could not be claimed, so it was not sent." };
    const { data: ticket } = await admin.from("support_tickets").select("id, number, email, name, subject, guest_token, user_id").eq("id", message.ticket_id).maybeSingle();
    if (!ticket) {
      await admin.from("support_reply_mail").delete().eq("message_id", message.id);
      return { ok: false, message: "Ticket not found." };
    }
    const info: TicketInfo = { id: ticket.id, number: ticket.number, email: ticket.email, name: ticket.name, subject: ticket.subject, token: ticket.guest_token, signed_in_owner: Boolean(ticket.user_id) };
    const sent = await notifyStaffReply(info, message.body);
    if (!sent.ok) {
      await admin.from("support_reply_mail").delete().eq("message_id", message.id);
      return { ok: false, message: sent.error || "The reply email did not send." };
    }
    await admin.from("support_reply_mail").update({ provider_id: sent.id ?? null }).eq("message_id", message.id);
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
    const html = designed ? designed.email.html : fillAuthTemplate(auth!.html);
    const text = designed ? designed.email.text : subject;
    const res = await sendEmail(adminEmail, `[Test] ${subject}`, text, html);
    if (!res.ok) return { ok: false, message: res.error || "Email is not configured." };
    await sb.rpc("admin_log", { p_action: "email_test", p_target_type: "email", p_target_id: key, p_reason: "Admin test send" });
    return { ok: true, message: `Test email sent to ${adminEmail}.` };
  }

  if (op === "retry_send" || op === "refund_send") {
    const sendId = String(body.sendId || "");
    const reason = String(body.reason || "").trim();
    if (reason.length < 3) return { ok: false, message: "Enter a short reason." };
    const admin = privileged();
    const { data: send } = await admin.from("sends").select("*").eq("id", sendId).maybeSingle();
    if (!send) return { ok: false, message: "Send not found." };
    if (op === "retry_send") {
      if (!SUPPORT_WRITE.includes(role)) return { ok: false, message: "Your role cannot retry a send." };
      if (!canRetrySend(send)) return { ok: false, message: "Only a failed paid send that was not refunded can be retried." };
      if (!methodConfigured(send.method as SendMethod)) return { ok: false, message: "The mail or fax provider key is missing, so this send cannot be retried." };
      const { data: claimed } = await admin.from("sends").update({ status: "paid", error: null, updated_at: new Date().toISOString() }).eq("id", sendId).eq("status", "failed").is("refunded_at", null).select("id").maybeSingle();
      if (!claimed) return { ok: false, message: "This send is already being retried." };
      try {
        const result = await completeSend(admin, sendId);
        if (!result.ok) {
          await admin.from("sends").update({ status: "failed", error: result.error || "Retry failed", updated_at: new Date().toISOString() }).eq("id", sendId).neq("status", "sent");
          return { ok: false, message: result.error || "Retry failed." };
        }
        await sb.rpc("admin_log", { p_action: "send_retry", p_target_type: "send", p_target_id: sendId, p_reason: reason });
        return { ok: true, message: "Send retried. The confirmation went to the person who paid." };
      } catch (err) {
        const message = err instanceof Error ? err.message : "Retry failed";
        await admin.from("sends").update({ status: "failed", error: message, updated_at: new Date().toISOString() }).eq("id", sendId).neq("status", "sent");
        return { ok: false, message };
      }
    }
    if (!WRITE_BILLING.includes(role)) return { ok: false, message: "Your role cannot refund a send." };
    if (!canRefundSend(send)) return { ok: false, message: "Only a failed send that is not already refunded can be refunded." };
    if (!send.stripe_session || !stripeConfigured()) return { ok: false, message: "No Stripe payment on this send." };
    const { data: claimed } = await admin.from("sends").update({ refunded_at: new Date().toISOString(), updated_at: new Date().toISOString() }).eq("id", sendId).eq("status", "failed").is("refunded_at", null).select("id").maybeSingle();
    if (!claimed) return { ok: false, message: "This send is no longer available to refund." };
    try {
      const session = await stripe().checkout.sessions.retrieve(send.stripe_session);
      const pi = typeof session.payment_intent === "string" ? session.payment_intent : session.payment_intent?.id;
      if (!pi) {
        await admin.from("sends").update({ refunded_at: null, updated_at: new Date().toISOString() }).eq("id", sendId);
        return { ok: false, message: "Payment not found." };
      }
      const refund = await stripe().refunds.create({ payment_intent: pi }, { idempotencyKey: `send-refund-${sendId}` });
      const { error } = await sb.rpc("admin_log", { p_action: "send_refund", p_target_type: "send", p_target_id: sendId, p_after: { refund_id: refund.id, amount: refund.amount }, p_reason: reason });
      if (error) return { ok: false, message: "Stripe already refunded this payment, but the audit row could not be saved." };
      return { ok: true, message: "Send payment refunded." };
    } catch (err) {
      await admin.from("sends").update({ refunded_at: null, updated_at: new Date().toISOString() }).eq("id", sendId);
      return { ok: false, message: err instanceof Error ? err.message : "The refund did not go through." };
    }
  }

  if (op === "rerun_job") {
    if (!JOB_WRITE.includes(role)) return { ok: false, message: "Your role cannot rerun jobs." };
    const job = String(body.job || "");
    if (!isManualJob(job)) return { ok: false, message: "That job cannot be run by hand." };
    const name = jobName(job);
    try {
      let detail: Record<string, unknown> = {};
      if (job === "release-stuck-scans") detail = { released: await cronRpc<number>("cron_release_stuck_scans") };
      else if (job === "daily-metrics") {
        await cronRpc("cron_daily_metrics");
        await privileged().rpc("expire_complimentary_premium");
      } else await cronRpc("cron_uptime_tick");
      await privileged().rpc("job_run_write", { p_job: job, p_source: "admin", p_ok: true, p_detail: detail, p_error: null });
      await sb.rpc("admin_log", { p_action: "job_rerun", p_target_type: "job", p_target_id: job, p_reason: String(body.reason || "Run now") });
      return { ok: true, message: `${name} finished.` };
    } catch (err) {
      const message = err instanceof Error ? err.message : "Job failed";
      await privileged().rpc("job_run_write", { p_job: job, p_source: "admin", p_ok: false, p_detail: null, p_error: message });
      await sb.rpc("admin_log", { p_action: "job_rerun_failed", p_target_type: "job", p_target_id: job, p_reason: message });
      return { ok: false, message: `${name} failed.` };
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
      await grantCasePass(sb, { userId, caseId, ref: `admin-${caseId}-${Date.now()}`, source: "admin", amount: 0 });
      await sb.rpc("admin_log", { p_action: "case_pass_grant", p_target_type: "case", p_target_id: caseId, p_reason: reason });
      return { ok: true, message: "Case pass granted." };
    }
    const ref = String(body.ref || "");
    if (!ref) return { ok: false, message: "Case pass reference missing." };
    const changed = await revokeCasePass(sb, ref);
    if (!changed) return { ok: false, message: "That case pass was not revoked." };
    await sb.rpc("admin_log", { p_action: "case_pass_revoke", p_target_type: "case_pass", p_target_id: ref, p_reason: reason });
    return { ok: true, message: "Case pass revoked. This does not refund a paid pass." };
  }

  return { ok: false, message: "That operation is not allowed." };
}
