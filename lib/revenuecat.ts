import crypto from "node:crypto";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export type RevenueCatEvent = {
  type?: string;
  app_user_id?: string;
  original_app_user_id?: string;
  aliases?: string[];
  product_id?: string;
  store?: string;
  period_type?: string;
  expiration_at_ms?: number | null;
  event_timestamp_ms?: number | null;
  original_transaction_id?: string;
  transaction_id?: string;
};

export type RevenueCatMapped =
  | { action: "ignore"; reason: string }
  | {
      action: "apply";
      store: "apple" | "google";
      userId: string;
      txId: string;
      status: "trialing" | "active" | "past_due" | "canceled";
      periodEnd: string | null;
      signedAt: string;
      interval: "month" | "year";
    };

/** Timing-safe verification of the RevenueCat webhook Authorization header. */
export function verifyRevenueCatAuth(headerValue: string | null, expectedSecret: string | undefined): boolean {
  if (!expectedSecret || !headerValue) return false;
  const got = headerValue.replace(/^Bearer\s+/i, "").trim();
  const a = Buffer.from(got, "utf8");
  const b = Buffer.from(expectedSecret.trim(), "utf8");
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

/** Maps a RevenueCat webhook event into the normalized subscription fields written by billing_apply_apple / billing_apply_google. */
export function mapRevenueCatEvent(event: RevenueCatEvent | null | undefined, nowMs = Date.now()): RevenueCatMapped {
  if (!event?.type) return { action: "ignore", reason: "no event" };
  if (event.type === "TEST") return { action: "ignore", reason: "TEST" };

  const candidates = [event.app_user_id, event.original_app_user_id, ...(event.aliases ?? [])];
  const userId = candidates.find((x): x is string => typeof x === "string" && UUID.test(x))?.toLowerCase() ?? null;
  if (!userId) return { action: "ignore", reason: "no app user" };

  const trial = String(event.period_type || "").toUpperCase() === "TRIAL";
  let status: "trialing" | "active" | "past_due" | "canceled";
  switch (event.type) {
    case "INITIAL_PURCHASE":
    case "RENEWAL":
    case "PRODUCT_CHANGE":
    case "UNCANCELLATION":
    case "CANCELLATION":
    case "SUBSCRIPTION_EXTENDED":
    case "TEMPORARY_ENTITLEMENT_GRANT":
      status = trial ? "trialing" : "active";
      break;
    case "BILLING_ISSUE":
      status = "past_due";
      break;
    case "EXPIRATION":
      status = "canceled";
      break;
    default:
      return { action: "ignore", reason: event.type };
  }

  const storeRaw = String(event.store || "").toUpperCase();
  const store: "apple" | "google" = storeRaw === "PLAY_STORE" ? "google" : "apple";
  const txId = String(event.original_transaction_id || event.transaction_id || `rc:${userId}`).slice(0, 255);
  const interval: "month" | "year" = /year|annual/i.test(event.product_id || "") ? "year" : "month";
  const periodEnd = event.expiration_at_ms ? new Date(Number(event.expiration_at_ms)).toISOString() : null;
  const signedAt = new Date(Number(event.event_timestamp_ms) || nowMs).toISOString();

  return { action: "apply", store, userId, txId, status, periodEnd, signedAt, interval };
}
