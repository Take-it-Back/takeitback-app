import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { appleState, applyApple, verifyNotification, verifyRenewalInfo, verifyTransaction } from "@/lib/apple";
import { APPLE_CASE_PASS } from "@/lib/appleProducts";
import { revokeCasePass } from "@/lib/plan";
import { publishableKey, supabaseUrl } from "@/lib/supabase/keys";
import { readJson } from "@/lib/validate";
import { z } from "zod";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// App Store Server Notifications (version 2): renewals, cancellations, billing problems and refunds.
// Set this URL for both Production and Sandbox in App Store Connect → App Information.
export async function POST(request: Request) {
  const body = await readJson(request, z.object({ signedPayload: z.string().max(100000).optional() }).passthrough());
  if (!body.ok) return body.response;
  const { signedPayload } = body.data;
  if (!signedPayload) return NextResponse.json({ error: "Bad request" }, { status: 400 });

  let note;
  try {
    note = await verifyNotification(signedPayload);
  } catch {
    return NextResponse.json({ error: "Bad signature" }, { status: 400 });
  }
  if (note.notificationType === "TEST") return NextResponse.json({ ok: true, test: true });

  const txJws = note.data?.signedTransactionInfo;
  if (!txJws) return NextResponse.json({ ok: true, skipped: true });
  try {
    const tx = await verifyTransaction(txJws);
    const renewal = note.data?.signedRenewalInfo ? await verifyRenewalInfo(note.data.signedRenewalInfo).catch(() => null) : null;
    if (tx.productId === APPLE_CASE_PASS) {
      // Case passes are one-time purchases: only a refund changes anything.
      if ((note.notificationType === "REFUND" || note.notificationType === "REVOKE") && tx.transactionId) {
        const supabase = createClient(supabaseUrl(), publishableKey(), { auth: { persistSession: false } });
        await revokeCasePass(supabase, `apple:${tx.transactionId}`);
      }
      return NextResponse.json({ ok: true });
    }
    const state = appleState(tx, renewal);
    if (!state) return NextResponse.json({ ok: true, skipped: true });
    const supabase = createClient(supabaseUrl(), publishableKey(), { auth: { persistSession: false } });
    const hint = state.userHint && UUID.test(state.userHint) ? state.userHint.toLowerCase() : null;
    const saved = await applyApple(supabase, hint, state);
    return NextResponse.json({ ok: true, matched: Boolean(saved) });
  } catch (e) {
    console.error("apple notification failed", e);
    // A 5xx makes Apple retry later.
    return NextResponse.json({ error: "Try again" }, { status: 500 });
  }
}
