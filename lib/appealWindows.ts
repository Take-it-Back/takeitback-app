export type InsurancePlanType = "employer" | "aca_marketplace" | "medicare" | "medicare_advantage" | "medicaid";

export type MedicaidRuleHint = {
  medicaid_days?: number | null;
  medicaid_name?: string | null;
};

export function normalizeInsurancePlanType(raw?: string | null): InsurancePlanType | null {
  if (!raw) return null;
  const v = raw.trim().toLowerCase().replace(/[\s-]+/g, "_");
  if (v === "employer" || v === "erisa" || v === "job" || v === "group") return "employer";
  if (v === "aca" || v === "aca_marketplace" || v === "marketplace" || v === "individual") return "aca_marketplace";
  if (v === "medicare_advantage" || v === "part_c" || v === "ma") return "medicare_advantage";
  if (v === "medicare" || v === "original_medicare") return "medicare";
  if (v === "medicaid" || v === "chip") return "medicaid";
  return null;
}

function addDaysISO(dateISO: string, days: number): string {
  const d = new Date(dateISO + "T12:00:00Z");
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/**
 * Fallback insurance appeal window when a denial letter does not print an explicit deadline.
 * Printed deadlines on the denial letter always take precedence (handled in analyzeCase).
 */
export function insuranceAppealWindow(
  received: string,
  planType?: InsurancePlanType | string | null,
  medicaidRule?: MedicaidRuleHint | null,
): { title: string; due: string; days: number; note: string } {
  const kind = normalizeInsurancePlanType(planType);
  switch (kind) {
    case "medicare_advantage":
      return {
        title: "Request Medicare Advantage reconsideration",
        due: addDaysISO(received, 65),
        days: 65,
        note: "Medicare Advantage plans allow 65 days to request plan reconsideration. Check your denial letter for the exact date.",
      };
    case "medicare":
      return {
        title: "Request Medicare redetermination",
        due: addDaysISO(received, 120),
        days: 120,
        note: "Original Medicare allows 120 days to request a redetermination. Check your Medicare Summary Notice for the exact date.",
      };
    case "medicaid": {
      const days = medicaidRule?.medicaid_days && medicaidRule.medicaid_days > 0 ? medicaidRule.medicaid_days : 90;
      const agency = medicaidRule?.medicaid_name ? ` (${medicaidRule.medicaid_name})` : "";
      return {
        title: "Request a Medicaid fair hearing",
        due: addDaysISO(received, days),
        days,
        note: `Medicaid${agency} allows ${days} days from the notice to request an appeal or fair hearing (managed care plans typically require appealing to the plan within 60 days first). Check your letter for the exact date.`,
      };
    }
    case "employer":
      return {
        title: "Send your appeal",
        due: addDaysISO(received, 180),
        days: 180,
        note: "Employer plans generally allow 180 days to file an internal appeal. Check your denial letter for the exact date.",
      };
    case "aca_marketplace":
      return {
        title: "Send your appeal",
        due: addDaysISO(received, 180),
        days: 180,
        note: "ACA Marketplace plans allow 180 days to file an internal appeal. Check your denial letter for the exact date.",
      };
    default:
      return {
        title: "Send your appeal",
        due: addDaysISO(received, 180),
        days: 180,
        note: "Most employer and ACA Marketplace plans allow 180 days to appeal a denial (Medicare Advantage is 65 days, Original Medicare is 120 days, and Medicaid is usually 30 to 90 days). Check your letter for the exact date.",
      };
  }
}
