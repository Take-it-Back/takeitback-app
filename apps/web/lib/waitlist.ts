"use server";
import { createClient } from "@supabase/supabase-js";
import { z } from "zod";
import { publishableKey, supabaseUrl } from "@/lib/supabase/keys";

const Email = z.string().trim().toLowerCase().email().max(254);

/** "Tell me when the app is out" — stores the email for the iPhone/Android launch announcement. */
export async function joinAppWaitlist(_prev: { ok?: boolean; error?: string } | null, formData: FormData) {
  const parsed = Email.safeParse(String(formData.get("email") || ""));
  const email = parsed.success ? parsed.data : "";
  const platform = ["iphone", "android", "both"].includes(String(formData.get("platform"))) ? String(formData.get("platform")) : "both";
  if (!parsed.success) return { error: "That email doesn't look right." };
  const sb = createClient(supabaseUrl(), publishableKey(), { auth: { persistSession: false } });
  const { error } = await sb.from("app_waitlist").insert({ email, platform });
  if (error && error.code !== "23505") return { error: "Something went wrong. Please try again." };
  return { ok: true };
}
