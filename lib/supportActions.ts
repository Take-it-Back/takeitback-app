"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { createClient, getSessionUser } from "@/lib/supabase/server";
import { appPlatform } from "@/lib/appContext";
import { z } from "zod";
import { readForm } from "@/lib/validate";
import { notifyCustomerReply, notifyNewTicket, type TicketInfo } from "@/lib/support";
import { serverTrack } from "@/lib/server-events";

export type FormState = { error?: string } | undefined;

const KNOWN = /Please|You've|We're|That's|Messages can/;
const friendly = (m?: string) => (m && KNOWN.test(m) ? m : "That didn't go through. Please try again in a minute.");
const str = (fd: FormData, k: string) => String(fd.get(k) ?? "").trim();

// Input checks (zod). The database functions check permissions; these keep malformed input out.
const optUuid = z.union([z.literal(""), z.string().uuid()]).optional();
const NewTicket = z.object({ subject: z.string().max(200).optional(), message: z.string().max(10000).optional(), topic: z.string().max(40).optional(), page: z.string().max(2000).optional(),
  case_id: optUuid, email: z.string().max(320).optional(), name: z.string().max(200).optional(), website: z.string().optional() }).passthrough();
const Reply = z.object({ ticket: z.string().uuid(), token: z.string().max(200).optional(), body: z.string().max(10000), back: z.string().max(500).optional() }).passthrough();
const Status = z.object({ ticket: z.string().uuid(), status: z.enum(["open", "waiting", "closed"]), token: z.string().max(200).optional(), back: z.string().max(500).optional() }).passthrough();

/** Opens a support request from the website, the app, or the signed-out contact form. */
export async function createSupportTicket(_: FormState, fd: FormData): Promise<FormState> {
  // Bots fill every field; people never see this one.
  if (str(fd, "website")) redirect("/support?sent=1");
  if (!readForm(fd, NewTicket).ok) return { error: "Please check the form and try again." };
  const { supabase, user } = await getSessionUser();
  const platform = (await appPlatform()) || "web";
  const message = str(fd, "message");
  const { data, error } = await supabase.rpc("support_create", {
    p_subject: str(fd, "subject"),
    p_message: message,
    p_topic: str(fd, "topic") || "other",
    p_platform: platform,
    p_page: str(fd, "page").slice(0, 300) || null,
    p_case_id: str(fd, "case_id") || null,
    p_email: user ? null : str(fd, "email"),
    p_name: str(fd, "name") || null,
  });
  if (error || !data) return { error: friendly(error?.message) };
  const t = data as TicketInfo & { token: string | null };
  await notifyNewTicket({ ...t, signed_in_owner: Boolean(user) }, message);
  // Signed-in feedback only. Guests have no person id, and the message itself is never sent to analytics.
  if (user) await serverTrack("feedback_sent", user.id, { topic: str(fd, "topic") || "other", platform });
  redirect(user ? `/app/support/${t.id}?new=1` : `/support/t/${t.token}?new=1`);
}

/** Adds a message to a request. The database decides who may: staff, the owner, or a guest with the private link. */
export async function replySupportTicket(_: FormState, fd: FormData): Promise<FormState> {
  if (!readForm(fd, Reply).ok) return { error: "Please write a message under 10,000 characters." };
  const supabase = await createClient();
  const ticket = str(fd, "ticket");
  const token = str(fd, "token") || null;
  const body = str(fd, "body");
  const back = str(fd, "back");
  const { data, error } = await supabase.rpc("support_reply", { p_ticket: ticket, p_body: body, p_token: token });
  if (error || !data) return { error: friendly(error?.message) };
  const t = data as TicketInfo & { from_staff: boolean; token: string | null };
  if (t.from_staff) {
    await supabase.rpc("admin_log", { p_action: "support.replied", p_target_type: "support_ticket", p_target_id: ticket, p_after: { chars: body.length } });
    const { runAdminOp } = await import("@/lib/adminOps");
    const latest = await supabase.rpc("admin_latest_staff_message", { p_ticket: ticket });
    const messageId = (latest.data as { id?: string } | null)?.id;
    const sent = await runAdminOp({ op: "support_reply_email", ticketId: ticket, messageId });
    if (!sent.ok) return { error: "Your reply was saved, but the email to them didn't send. They'll still see it when they open the request." };
  } else {
    await notifyCustomerReply(t, body);
  }
  if (back.startsWith("/")) {
    revalidatePath(back);
    redirect(back);
  }
  return undefined;
}

/** Close or reopen a request (staff can also mark it as waiting on the person). */
export async function setSupportStatus(fd: FormData) {
  if (!readForm(fd, Status).ok) return;
  const supabase = await createClient();
  const back = str(fd, "back");
  const { error } = await supabase.rpc("support_set_status", { p_ticket: str(fd, "ticket"), p_status: str(fd, "status"), p_token: str(fd, "token") || null });
  // Staff changes go in the admin audit log; for anyone else admin_log refuses and nothing is written.
  if (!error && !str(fd, "token")) await supabase.rpc("admin_log", { p_action: "support.status_set", p_target_type: "support_ticket", p_target_id: str(fd, "ticket"), p_after: { status: str(fd, "status") } });
  if (back.startsWith("/")) {
    revalidatePath(back);
    redirect(back);
  }
}
