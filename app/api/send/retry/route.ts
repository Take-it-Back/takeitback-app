import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { completeSend } from "@/lib/sendFlow";
import { readForm } from "@/lib/validate";
import { z } from "zod";

export const maxDuration = 60;

export async function POST(request: Request) {
  const origin = new URL(request.url).origin;
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getClaims();
  const userId = auth?.claims?.sub;
  if (userId) {
    const { accountPaused } = await import("@/lib/suspended");
    if (await accountPaused(supabase, userId)) return NextResponse.redirect(`${origin}/app`, { status: 303 });
  }
  const f = readForm(await request.formData(), z.object({ send_id: z.string().uuid() }).passthrough());
  if (!f.ok) return NextResponse.redirect(`${origin}/app`, { status: 303 });
  const r = await completeSend(supabase, f.data.send_id);
  if (!r.caseId) return NextResponse.redirect(`${origin}/app`, { status: 303 });
  const note = r.ok ? "Sent!" : `Still couldn't send: ${r.error}. Contact hello@takeitback.app and we'll sort it out or refund you.`;
  return NextResponse.redirect(`${origin}/app/cases/${r.caseId}/letter?id=${r.letterId}&note=${encodeURIComponent(note)}`, { status: 303 });
}
