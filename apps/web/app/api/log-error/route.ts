import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { logError } from "@/lib/limits";
import { readJson } from "@/lib/validate";
import { z } from "zod";

// Client-side crashes reported by the app's error screen.
export async function POST(request: Request) {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  if (!data?.claims?.sub) return NextResponse.json({ ok: false }, { status: 401 });
  const body = await readJson(request, z.object({ message: z.string().max(4000).default(""), path: z.string().max(500).default("") }));
  if (!body.ok) return body.response;
  const { message, path } = body.data;
  await logError(supabase, "app", String(message).slice(0, 1000), String(path).slice(0, 300));
  return NextResponse.json({ ok: true });
}
