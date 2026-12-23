"use server";

import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/supabase/server";
import { requireAdminRole } from "@/lib/adminRole";
import { BILLING_WRITE_ROLES, validateBillingAction } from "@/lib/adminBilling";
import { stripe, stripeConfigured } from "@/lib/stripe";

export async function runAdminBillingAction(formData: FormData): Promise<{ ok: boolean; message: string }> {
  const { supabase } = await requireUser();
  await requireAdminRole(supabase, BILLING_WRITE_ROLES);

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
    const { error } = await supabase.rpc("admin_billing_adjust", {
      p_user: parsed.userId,
      p_action: "cancel",
      p_days: null,
      p_reason: parsed.reason,
    });
    if (error) return { ok: false, message: error.message };
    revalidatePath("/app/admin/users");
    return { ok: true, message: "Subscription canceled and recorded in the audit log." };
  }

  if (parsed.action === "refund") {
    if (!stripeConfigured()) {
      return { ok: false, message: "Stripe is not configured in this environment, so refunds cannot be issued here." };
    }
    if (!stripeCustomerId) {
      return { ok: false, message: "This account has no Stripe customer ID on file." };
    }
    try {
      const charges = await stripe().charges.list({ customer: stripeCustomerId, limit: 5 });
      const latest = charges.data.find((c) => c.paid && !c.refunded);
      if (!latest) return { ok: false, message: "No refundable paid Stripe charge found for this customer." };
      await stripe().refunds.create({ charge: latest.id, reason: "requested_by_customer" });
    } catch (err) {
      return { ok: false, message: err instanceof Error ? err.message : "Stripe refund failed." };
    }
    const { error } = await supabase.rpc("admin_billing_adjust", {
      p_user: parsed.userId,
      p_action: "log_refund",
      p_days: null,
      p_reason: parsed.reason,
    });
    if (error) return { ok: false, message: error.message };
    revalidatePath("/app/admin/users");
    return { ok: true, message: "Latest Stripe charge refunded and recorded in the audit log." };
  }

  const { error } = await supabase.rpc("admin_billing_adjust", {
    p_user: parsed.userId,
    p_action: "extend",
    p_days: parsed.days,
    p_reason: parsed.reason,
  });
  if (error) return { ok: false, message: error.message };
  revalidatePath("/app/admin/users");
  return { ok: true, message: `Extended Premium access by ${parsed.days} days and logged to audit trail.` };
}
