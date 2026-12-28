/** Complimentary Premium ends when current_period_end has passed. Paid store plans are unchanged. */
export function complimentaryExpired(
  plan: string | null | undefined,
  billingSource: string | null | undefined,
  periodEnd: string | null | undefined,
  now = new Date(),
): boolean {
  if (plan !== "premium") return false;
  if (billingSource === "stripe" || billingSource === "apple" || billingSource === "google") return false;
  if (!periodEnd) return false;
  return new Date(periodEnd).getTime() <= now.getTime();
}
