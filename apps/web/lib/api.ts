"use client";
import { createApi } from "@takeitback/api";
import type { Database } from "@takeitback/shared";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/client";

let api: ReturnType<typeof createApi> | null = null;
/** The shared api bound to the browser's signed-in Supabase client. Use with the hooks in @takeitback/api/react. */
export function browserApi() {
  if (!api) api = createApi(createClient() as unknown as SupabaseClient<Database>);
  return api;
}
