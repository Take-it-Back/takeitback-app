"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { readForm } from "@/lib/validate";

const SetRole = z.object({ email: z.string().trim().email().max(320), role: z.string().regex(/^[a-z_]{1,30}$/), reason: z.string().max(500).optional() }).passthrough();
const Remove = z.object({ user: z.string().uuid() }).passthrough();

export type TeamState = { ok?: string; error?: string };
const clean = (m: string) => m.replace(/^.*?ERROR:\s*/, "");

export async function setRole(_: TeamState, f: FormData): Promise<TeamState> {
  if (!readForm(f, SetRole).ok) return { error: "Enter a valid email and role." };
  const supabase = await createClient();
  const email = String(f.get("email") ?? "").trim();
  const role = String(f.get("role") ?? "");
  if (!email) return { error: "Enter their email." };
  const { error } = await supabase.rpc("admin_team_set", { p_email: email, p_role: role, p_reason: String(f.get("reason") ?? "") || null });
  if (error) return { error: error.code === "42501" ? "Only an owner can change the team." : clean(error.message) };
  revalidatePath("/app/admin/team");
  revalidatePath("/app/admin/settings");
  return { ok: `${email} is now ${role === "readonly" ? "read only" : role}.` };
}

export async function removeMember(f: FormData): Promise<{ ok: boolean; message: string }> {
  if (!readForm(f, Remove).ok) return { ok: false, message: "That team member could not be removed." };
  const reason = String(f.get("reason") ?? "").trim();
  if (reason.length < 3) return { ok: false, message: "Enter a short reason." };
  const supabase = await createClient();
  const { error } = await supabase.rpc("admin_team_remove", { p_user: String(f.get("user") ?? ""), p_reason: reason });
  if (error) return { ok: false, message: error.code === "42501" ? "Only an owner can change the team." : clean(error.message) };
  revalidatePath("/app/admin/team");
  revalidatePath("/app/admin/settings");
  return { ok: true, message: "Team member removed." };
}
