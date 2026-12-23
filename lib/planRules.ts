export const PRICES = {
  monthly: { amount: 1499, label: "$14.99", interval: "month" as const, per: "a month" },
  yearly: { amount: 5900, label: "$59", interval: "year" as const, per: "a year" },
};
/** What the yearly plan saves against paying monthly for a year, in percent. */
export const YEARLY_SAVES = Math.round((1 - PRICES.yearly.amount / (PRICES.monthly.amount * 12)) * 100);
/** The free trial is offered on the yearly plan only. */
export const TRIAL_DAYS = 7;
export const TRIAL_PLAN = "yearly" as const;
export const FREE_SCANS_PER_MONTH = 1;
/** One-time unlock of a single case. */
export const CASE_PASS = { amount: 2499, label: "$24.99", days: 60 };

/** Whether a profile's plan and plan_status grant Premium access. */
export function isPremiumStatus(plan: string | null | undefined, planStatus: string | null | undefined): boolean {
  return plan === "premium" && ["active", "trialing", "past_due"].includes(planStatus || "");
}

/** The auto-renewal terms shown next to the button and saved with the person's consent (California ARL and similar laws). */
export function renewalTerms(which: keyof typeof PRICES, trialEligible: boolean, from = new Date(), freeMonths = 0) {
  const p = PRICES[which];
  const trial = trialEligible && which === TRIAL_PLAN;
  const days = (trial ? TRIAL_DAYS : 0) + freeMonths * 30;
  const first = new Date(from.getTime() + days * 86400000).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric", timeZone: "America/New_York" });
  return days > 0
    ? `Free for ${days} days, then ${p.label} ${p.per} starting ${first}, renewing automatically every ${p.interval} until you cancel. Cancel online anytime in Settings before ${first} and you won't be charged.`
    : `${p.label} ${p.per}, charged today and renewing automatically every ${p.interval} until you cancel. Cancel online anytime in Settings; you keep Premium until the end of the period you paid for.`;
}
