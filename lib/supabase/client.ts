"use client";
import { createBrowserClient } from "@supabase/ssr";
import { publishableKey, supabaseUrl } from "@/lib/supabase/keys";

export function createClient() {
  const isAdminHttps = typeof window !== "undefined" && window.location.hostname.startsWith("admin.") && window.location.protocol === "https:";
  return createBrowserClient(
    supabaseUrl(),
    publishableKey(),
    isAdminHttps ? { cookieOptions: { sameSite: "none", secure: true, path: "/" } } : undefined
  );
}
