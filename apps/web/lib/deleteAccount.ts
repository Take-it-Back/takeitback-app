import type { SupabaseClient } from "@supabase/supabase-js";
import { logError } from "@/lib/limits";

/** Deletes the signed-in person's account end to end: files, web billing, Sign in with Apple access, then the account (rows cascade).
 *  Used by the website (Settings) and the phone app (/api/account/delete). The client must be signed in as that person. */
export async function deleteAccountFor(supabase: SupabaseClient, userId: string) {
  const user = { id: userId };
  // Remove every file under the user's folder, then the account (rows cascade).
  const { data: caseDirs } = await supabase.storage.from("case-files").list(user.id, { limit: 1000 });
  for (const dir of caseDirs || []) {
    const { data: files } = await supabase.storage.from("case-files").list(`${user.id}/${dir.name}`, { limit: 1000 });
    if (files?.length) await supabase.storage.from("case-files").remove(files.map((f) => `${user.id}/${dir.name}/${f.name}`));
  }
  // Stop web billing first: a deleted account must not keep being charged.
  const { data: billing } = await supabase.from("profiles").select("stripe_customer_id, stripe_subscription_id").eq("id", user.id).maybeSingle();
  if (billing?.stripe_customer_id) {
    const { stripe, stripeConfigured } = await import("@/lib/stripe");
    if (stripeConfigured()) {
      try {
        // Deleting the customer cancels their subscriptions right away and removes their saved card and details.
        await stripe().customers.del(billing.stripe_customer_id);
      } catch (e) {
        await logError(supabase, "delete-account", `Stripe cleanup failed: ${e instanceof Error ? e.message : "unknown"}`, "/app/you", user.id);
        throw new Error("We couldn't cancel your subscription automatically, so your account wasn't deleted yet. Please try again or email hello@takeitback.app.");
      }
    }
  }
  // If they signed in with Apple from the iPhone app, tell Apple to cut off our access too.
  const { data: apple } = await supabase.rpc("take_apple_refresh_token");
  const tok = (apple as { refresh_token: string; client_id: string }[] | null)?.[0];
  if (tok) {
    const { revokeAppleToken } = await import("@/lib/appleSignin");
    await revokeAppleToken(tok.refresh_token, tok.client_id).catch(() => false);
  }
  const { error } = await supabase.rpc("delete_my_account");
  if (error) throw new Error(error.message);
}
