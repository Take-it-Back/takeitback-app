import { sendEmail } from "./email";
import { letterSentEmail } from "./emails/templates";
import type { SupabaseClient } from "@supabase/supabase-js";
import { stripe } from "./stripe";
import { dispatchSend, SEND_PRICES, setSendStatus, type Address, type SendMethod } from "./send";
import { recordLetterSent } from "./letterSent";
import { sendWasRefunded } from "./sendGuards";
import { todayISO } from "./format";

async function paymentRefunded(sessionId: string): Promise<boolean> {
  const session = await stripe().checkout.sessions.retrieve(sessionId);
  const pi = typeof session.payment_intent === "string" ? session.payment_intent : session.payment_intent?.id;
  if (!pi) return false;
  const intent = await stripe().paymentIntents.retrieve(pi);
  const chargeId = typeof intent.latest_charge === "string" ? intent.latest_charge : intent.latest_charge?.id;
  if (!chargeId) return false;
  const charge = await stripe().charges.retrieve(chargeId);
  return Boolean(charge.refunded);
}

/** Confirms the Stripe payment for a send, then mails or faxes it. */
export async function completeSend(supabase: SupabaseClient, sendId: string) {
  const { data: send } = await supabase.from("sends").select("*").eq("id", sendId).maybeSingle();
  if (!send) return { ok: false as const, error: "Not found", caseId: null, letterId: null };
  const base = { caseId: send.case_id as string, letterId: send.letter_id as string };
  if (send.status === "sent") return { ok: true as const, ...base };
  if (send.refunded_at) return { ok: false as const, error: "This send was refunded", ...base };
  if (!send.stripe_session) return { ok: false as const, error: "Payment not found", ...base };
  const session = await stripe().checkout.sessions.retrieve(send.stripe_session);
  if (session.payment_status !== "paid" || session.metadata?.send_id !== send.id) return { ok: false as const, error: "Payment not completed", ...base };
  if (sendWasRefunded(send, await paymentRefunded(send.stripe_session))) return { ok: false as const, error: "This payment was refunded", ...base };
  const expected = SEND_PRICES[send.method as SendMethod]?.cents;
  if (!expected || (session.amount_total ?? 0) < expected || send.price_cents !== expected) return { ok: false as const, error: "Payment doesn't match this request", ...base };
  if (send.status === "pending_payment") await setSendStatus(supabase, send.id, "paid", null, null);

  const addr = send.to_address as { to: Address; from: Address } | null;
  const result = await dispatchSend(supabase, { ...send, to_address: addr?.to ?? null }, addr?.from ?? null);
  if (!result.ok) return { ok: false as const, error: result.error, ...base };
  await recordLetterSent(supabase, send.letter_id, send.user_id, `${SEND_PRICES[send.method as SendMethod].name} (sent for you)`, todayISO());
  try {
    const { privileged } = await import("@/lib/supabase/privileged");
    const ownerId = send.user_id as string;
    const { data: owner } = await privileged().auth.admin.getUserById(ownerId);
    const email = owner?.user?.email;
    if (email) {
      const { data: prof } = await privileged().from("profiles").select("full_name").eq("id", ownerId).maybeSingle();
      const e = letterSentEmail({ name: prof?.full_name, method: send.method as SendMethod, to: send.to_name || addr?.to?.name || send.fax_number || "them", caseId: send.case_id });
      await sendEmail(email, e.subject, e.text, e.html);
    }
  } catch { /* confirmation email is best effort */ }
  return { ok: true as const, ...base };
}
