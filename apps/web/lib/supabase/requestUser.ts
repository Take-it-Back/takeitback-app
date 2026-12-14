import { createClient as createPlainClient, type SupabaseClient, type User } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/server";
import { publishableKey, supabaseUrl } from "@/lib/supabase/keys";

/**
 * The signed-in person for an API request, from the website's session cookie or, for the phone app,
 * an "Authorization: Bearer <Supabase access token>" header. The returned client acts as that person,
 * so row-level security applies either way.
 */
export async function requestUser(request: Request): Promise<{ supabase: SupabaseClient; user: User | null }> {
  const token = (request.headers.get("authorization") || "").match(/^Bearer\s+(.+)$/i)?.[1];
  if (token && token.split(".").length === 3) {
    const supabase = createPlainClient(supabaseUrl(), publishableKey(), {
      auth: { persistSession: false, autoRefreshToken: false },
      global: { headers: { Authorization: `Bearer ${token}` } },
    });
    const { data } = await supabase.auth.getUser(token);
    return { supabase, user: data.user ?? null };
  }
  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  return { supabase, user: data.user ?? null };
}
