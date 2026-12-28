import type { SupabaseClient } from "@supabase/supabase-js";
import { privileged } from "@/lib/supabase/privileged";
import { CASE_PASS, isPremiumStatus } from "./planRules";

export { PRICES, YEARLY_SAVES, TRIAL_DAYS, TRIAL_PLAN, FREE_SCANS_PER_MONTH, CASE_PASS, isPremiumStatus, renewalTerms } from "./planRules";

export type PlanInterval = "month" | "year";
export type PlanInfo = { premium: boolean; status: string | null; periodEnd: string | null; customer: string | null; source: "stripe" | "apple" | "google" | null; interval: PlanInterval | null };

export async function getPlan(supabase: SupabaseClient, userId: string): Promise<PlanInfo> {
  const { data } = await supabase
    .from("profiles")
    .select("plan, plan_status, plan_interval, current_period_end, stripe_customer_id, billing_source")
    .eq("id", userId)
    .maybeSingle();
  const { complimentaryExpired } = await import("./compAccess");
  const premium = isPremiumStatus(data?.plan, data?.plan_status) && !complimentaryExpired(data?.plan, data?.billing_source, data?.current_period_end);
  return { premium, status: data?.plan_status ?? null, periodEnd: data?.current_period_end ?? null, customer: data?.stripe_customer_id ?? null, source: (data?.billing_source as PlanInfo["source"]) ?? null, interval: (data?.plan_interval as PlanInterval | null) ?? null };
}

/** Premium for this case: your own plan, or the case owner's when you're a helper on it. */
export async function getCasePremium(supabase: SupabaseClient, userId: string, caseId: string) {
  const [plan, { data }] = await Promise.all([getPlan(supabase, userId), supabase.rpc("case_premium", { p_case: caseId })]);
  return plan.premium || data === true;
}

export async function scansThisMonth(supabase: SupabaseClient) {
  const now = new Date();
  const start = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1)).toISOString();
  const { count } = await supabase.from("cases").select("id", { count: "exact", head: true }).gte("created_at", start).eq("is_demo", false);
  return count ?? 0;
}

/** Records a Stripe subscription state through the locked-down database function. */
export async function applyBilling(
  supabase: SupabaseClient,
  args: { userId?: string | null; customer: string | null; subscription: string | null; status: string; periodEnd: number | null; interval?: PlanInterval | null }
) {
  const { error } = await privileged().rpc("billing_apply", {
    p_secret: process.env.BILLING_SECRET,
    p_user: args.userId ?? null,
    p_customer: args.customer,
    p_subscription: args.subscription,
    p_status: args.status,
    p_period_end: args.periodEnd ? new Date(args.periodEnd * 1000).toISOString() : null,
    p_interval: args.interval ?? null,
  });
  if (error) throw new Error(error.message);
}

/** Records a paid case pass through the locked-down database function. Safe to call twice for the same payment. */
export async function grantCasePass(
  supabase: SupabaseClient,
  args: { userId: string; caseId: string; ref: string; source: "stripe" | "apple" | "google" | "admin"; amount: number | null }
) {
  const { data, error } = await privileged().rpc("grant_case_pass", {
    p_secret: process.env.BILLING_SECRET,
    p_user: args.userId,
    p_case: args.caseId,
    p_ref: args.ref,
    p_source: args.source,
    p_days: CASE_PASS.days,
    p_amount: args.amount,
  });
  if (error) throw new Error(error.message);
  return data as string;
}

export async function revokeCasePass(supabase: SupabaseClient, ref: string) {
  const { data, error } = await privileged().rpc("revoke_case_pass", { p_secret: process.env.BILLING_SECRET, p_ref: ref });
  if (error) throw new Error(error.message);
  return data === true;
}
