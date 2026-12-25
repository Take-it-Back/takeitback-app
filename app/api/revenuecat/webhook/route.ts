import { NextResponse } from "next/server";
import { mapRevenueCatEvent, verifyRevenueCatAuth, type RevenueCatEvent } from "@/lib/revenuecat";
import { privileged } from "@/lib/supabase/privileged";

export const dynamic = "force-dynamic";

// RevenueCat webhook: validates the shared secret and syncs App Store and Google Play
// subscription events into the same profiles plan columns used by direct store handlers.
export async function POST(request: Request) {
  const secret = process.env.REVENUECAT_WEBHOOK_SECRET;
  if (!secret) {
    return NextResponse.json({ error: "RevenueCat webhook not configured" }, { status: 503 });
  }
  if (!verifyRevenueCatAuth(request.headers.get("authorization"), secret)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  let body: { event?: RevenueCatEvent } | null = null;
  try {
    body = (await request.json()) as { event?: RevenueCatEvent };
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const mapped = mapRevenueCatEvent(body?.event);
  if (mapped.action === "ignore") {
    return NextResponse.json({ ok: true, ignored: mapped.reason });
  }

  const db = privileged();
  if (mapped.store === "google") {
    const { error } = await db.rpc("billing_apply_google", {
      p_secret: process.env.BILLING_SECRET,
      p_user: mapped.userId,
      p_token: mapped.txId,
      p_status: mapped.status,
      p_period_end: mapped.periodEnd,
      p_signed_at: mapped.signedAt,
      p_interval: mapped.interval,
    });
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  } else {
    const { error } = await db.rpc("billing_apply_apple", {
      p_secret: process.env.BILLING_SECRET,
      p_user: mapped.userId,
      p_original_tx: mapped.txId,
      p_status: mapped.status,
      p_period_end: mapped.periodEnd,
      p_signed_at: mapped.signedAt,
      p_interval: mapped.interval,
    });
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ ok: true, store: mapped.store, status: mapped.status });
}
