import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { playReady } from "@/lib/google";
import { applyGoogleSubscription } from "@/lib/googleBilling";
import { revokeCasePass } from "@/lib/plan";
import { publishableKey, supabaseUrl } from "@/lib/supabase/keys";
import { readJson } from "@/lib/validate";
import { z } from "zod";

// Google Play real-time developer notifications (Pub/Sub push). The message only says "this purchase changed";
// we look the purchase up at Google ourselves, so a forged message can't change anything.
export async function POST(request: Request) {
  if (!playReady()) return NextResponse.json({ ok: true, skipped: "not configured" });
  const parsed = await readJson(request, z.object({ message: z.object({ data: z.string().max(100000).optional() }).passthrough().optional() }).passthrough());
  if (!parsed.ok) return parsed.response;
  const body = parsed.data;
  let note: {
    subscriptionNotification?: { purchaseToken?: string };
    voidedPurchaseNotification?: { purchaseToken?: string; orderId?: string; productType?: number };
    testNotification?: unknown;
  } = {};
  try {
    note = JSON.parse(Buffer.from(body.message?.data || "", "base64").toString("utf8"));
  } catch {
    return NextResponse.json({ ok: true, skipped: "unreadable" });
  }
  const supabase = createClient(supabaseUrl(), publishableKey(), { auth: { persistSession: false } });
  try {
    if (note.subscriptionNotification?.purchaseToken) {
      await applyGoogleSubscription(supabase, note.subscriptionNotification.purchaseToken, null);
    } else if (note.voidedPurchaseNotification?.orderId && note.voidedPurchaseNotification.productType === 2) {
      // A refunded or charged-back case pass (productType 2 = one-time product) stops unlocking the case.
      await revokeCasePass(supabase, `google:${note.voidedPurchaseNotification.orderId}`);
    } else if (note.voidedPurchaseNotification?.purchaseToken) {
      await applyGoogleSubscription(supabase, note.voidedPurchaseNotification.purchaseToken, null);
    }
  } catch (e) {
    console.error("google notification failed", e);
    return NextResponse.json({ error: "Try again" }, { status: 500 }); // Pub/Sub retries
  }
  return NextResponse.json({ ok: true });
}
