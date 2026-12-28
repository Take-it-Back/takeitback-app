import type { SupabaseClient } from "@supabase/supabase-js";

/** True when this account is paused and is not an admin. */
export async function accountPaused(supabase: SupabaseClient, userId: string): Promise<boolean> {
  const { data } = await supabase.from("profiles").select("suspended_at, is_admin").eq("id", userId).maybeSingle();
  return Boolean(data?.suspended_at && !data.is_admin);
}

export const PAUSED_MESSAGE = "This account is paused. Write to hello@takeitback.app if you think that is a mistake.";
