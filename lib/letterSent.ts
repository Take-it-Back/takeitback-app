import type { SupabaseClient } from "@supabase/supabase-js";
import { theirDeadline } from "./rules";
import { theirDeadlineFor } from "./letters";
import type { Category } from "./types";
import { serverTrack } from "./server-events";

/** Marks a letter sent and writes the deadline and event for the case owner. */
export async function recordLetterSent(
  supabase: SupabaseClient,
  letterId: string,
  ownerId: string,
  method: string,
  sentDate: string,
) {
  const { data: letter, error } = await supabase
    .from("letters")
    .update({ status: "sent", sent_method: method, sent_at: new Date(sentDate + "T12:00:00Z").toISOString() })
    .eq("id", letterId)
    .select("case_id, kind")
    .single();
  if (error || !letter) throw new Error(error?.message || "Letter not found");
  const { data: c } = await supabase.from("cases").select("category, stage").eq("id", letter.case_id).single();
  const td = theirDeadlineFor(letter.kind, theirDeadline((c?.category || "other") as Category, sentDate), sentDate);
  await Promise.all([
    supabase.from("deadlines").update({ done: true }).eq("case_id", letter.case_id).eq("owner", "you").eq("done", false),
    supabase.from("deadlines").insert({ case_id: letter.case_id, user_id: ownerId, title: td.title, due_date: td.due, owner: "them", rule_note: td.note }),
    supabase.from("events").insert({ case_id: letter.case_id, user_id: ownerId, title: `Letter sent by ${method}`, happened_at: new Date(sentDate + "T12:00:00Z").toISOString() }),
    supabase.from("cases").update({ status: "waiting", stage: Math.min(4, (c?.stage || 1) + 1) }).eq("id", letter.case_id),
  ]);
  await serverTrack("key_action", ownerId, { action: "letter_sent", method });
  const [{ count: sentCount }, { data: prof }] = await Promise.all([
    supabase.from("letters").select("id", { count: "exact", head: true }).eq("user_id", ownerId).eq("status", "sent"),
    supabase.from("profiles").select("created_at").eq("id", ownerId).maybeSingle(),
  ]);
  const createdMs = prof?.created_at ? Date.parse(prof.created_at) : NaN;
  if (sentCount === 1 && Number.isFinite(createdMs)) {
    const daysSinceSignup = Math.max(0, Math.floor((Date.now() - createdMs) / 86_400_000));
    if (daysSinceSignup <= 7) {
      await serverTrack("activated", ownerId, { action: "letter_sent", method, within_days: daysSinceSignup });
    }
  }
  return { ok: true as const, caseId: letter.case_id as string };
}
