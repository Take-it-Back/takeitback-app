import { NextResponse } from "next/server";
import { z } from "zod";
import { requestUser } from "@/lib/supabase/requestUser";
import { deleteAccountFor } from "@/lib/deleteAccount";
import { readJson } from "@/lib/validate";

// In-app account deletion for the phone app (Apple 5.1.1(v), Google Play). The app sends its sign-in token
// and { confirm: "DELETE" } after the person confirms. Same steps as Settings → Delete account on the website.
export async function POST(request: Request) {
  const { supabase, user } = await requestUser(request);
  if (!user) return NextResponse.json({ error: "Please sign in again." }, { status: 401 });
  const body = await readJson(request, z.object({ confirm: z.literal("DELETE") }));
  if (!body.ok) return body.response;
  try {
    await deleteAccountFor(supabase, user.id);
    return NextResponse.json({ ok: true });
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : "We couldn't delete your account. Please try again." }, { status: 500 });
  }
}
