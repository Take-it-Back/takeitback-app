import { createClient } from "@/lib/supabase/server";

export async function POST() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  // Relative, so people stay on the host they signed out from (app or admin).
  return new Response(null, { status: 303, headers: { Location: "/" } });
}
