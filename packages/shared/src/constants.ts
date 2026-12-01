/** Plans and prices shown in the apps. Charged amounts come from Stripe, Apple and Google; keep these in step. */
export const PLANS = {
  monthly: { label: "Premium monthly", priceUsd: 14.99 },
  yearly: { label: "Premium yearly", priceUsd: 59 },
  casePass: { label: "Case pass", priceUsd: 24.99 },
} as const;

/** Free accounts: scans per month. Enforced in the database (enforce_free_case_limit). */
export const FREE_SCANS_PER_MONTH = 1;

/** Minimum age to use the app (terms, sign-up). */
export const MINIMUM_AGE = 18;

export const CASE_CATEGORIES = ["medical", "insurance", "landlord", "debt", "other"] as const;
export type CaseCategory = (typeof CASE_CATEGORIES)[number];

export const SUPPORT_STATUSES = ["open", "waiting", "closed"] as const;

/** Store product ids (Apple and Google Play). Must match App Store Connect and Play Console. */
export const STORE_PRODUCTS = {
  apple: { monthly: "app.takeitback.premium.monthly", yearly: "app.takeitback.premium.yearly", casePass: "app.takeitback.casepass" },
  google: { premium: "app.takeitback.premium", basePlans: { monthly: "monthly", yearly: "yearly" }, casePass: "app.takeitback.casepass" },
} as const;
