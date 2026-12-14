import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@takeitback/shared";

/** Supabase queries shared by the web app and the phone app. Pass the signed-in client; row-level security decides what it returns. */
export function createApi(client: SupabaseClient<Database>) {
  return {
    async profile(userId: string) {
      const { data, error } = await client.from("profiles").select("id, full_name, state, plan, plan_status, language, remind_email").eq("id", userId).maybeSingle();
      if (error) throw error;
      return data;
    },
    async cases() {
      const { data, error } = await client.from("cases").select("id, title, category, status, stage, amount_at_stake, counterparty, updated_at, is_demo").order("updated_at", { ascending: false }).limit(100);
      if (error) throw error;
      return data;
    },
    async caseById(id: string) {
      const { data, error } = await client.from("cases").select("*").eq("id", id).maybeSingle();
      if (error) throw error;
      return data;
    },
    async deadlines(caseId?: string) {
      let q = client.from("deadlines").select("id, case_id, title, due_date, owner, done").order("due_date");
      if (caseId) q = q.eq("case_id", caseId);
      const { data, error } = await q.limit(200);
      if (error) throw error;
      return data;
    },
    async letters(caseId: string) {
      const { data, error } = await client.from("letters").select("id, kind, status, subject, recipient, sent_at, updated_at").eq("case_id", caseId).order("updated_at", { ascending: false });
      if (error) throw error;
      return data;
    },
    async toggleDeadline(id: string, done: boolean) {
      const { error } = await client.from("deadlines").update({ done }).eq("id", id);
      if (error) throw error;
    },
  };
}

export type Api = ReturnType<typeof createApi>;

/** Query keys, the same on web and mobile so caches and invalidation line up. */
export const queryKeys = {
  profile: (userId: string) => ["profile", userId] as const,
  cases: () => ["cases"] as const,
  case: (id: string) => ["case", id] as const,
  deadlines: (caseId?: string) => ["deadlines", caseId ?? "all"] as const,
  letters: (caseId: string) => ["letters", caseId] as const,
};
