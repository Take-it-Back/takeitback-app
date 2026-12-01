import { z } from "zod";
import { cronJob, cronRpc } from "@/lib/cron";
import { emailConfigured, sendEmail } from "@/lib/email";
import { reminderEmail } from "@/lib/emails/templates";
import { anyPushReady, sendPushToTargets, type PushTargets } from "@/lib/push";
import { timeZoneForState } from "@/lib/reminderTime";

// Daily at 18:30 UTC (between 8am and 8pm in every US time zone). Replaces the daily-reminders edge function.
// Email always; texts and phone alerts only 8am to 8pm in the person's time zone, never with case names.
// Premium accounts get every case; others only cases unlocked with a case pass (filtered in cron_reminder_batch).
// Each deadline is reminded at most once a day (last_reminded_on), so a rerun sends nothing twice.
export const dynamic = "force-dynamic";
export const maxDuration = 300;

const SITE = process.env.NEXT_PUBLIC_SITE_URL || "https://www.takeitback.app";

const Batch = z.array(
  z.object({
    user_id: z.string().uuid(),
    email: z.string().email().nullable(),
    name: z.string().nullable(),
    remind_email: z.boolean(),
    state: z.string().nullable(),
    phone: z.string().nullable(),
    sms_ok: z.boolean(),
    items: z.array(z.object({ id: z.string().uuid(), case_title: z.string().nullable(), title: z.string(), due_date: z.string(), owner: z.enum(["you", "them"]) })),
  })
);

const short = (d: string) => new Date(d + "T12:00:00Z").toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
const daysUntil = (d: string, today: string) => Math.round((Date.parse(d) - Date.parse(today)) / 86400000);
function isDaytime(state: string | null, now: Date) {
  const h = Number(new Intl.DateTimeFormat("en-US", { timeZone: timeZoneForState(state), hour: "numeric", hourCycle: "h23" }).format(now));
  return h >= 8 && h < 20;
}

async function sendText(to: string, body: string) {
  const sid = process.env.TWILIO_ACCOUNT_SID, token = process.env.TWILIO_AUTH_TOKEN, from = process.env.TWILIO_FROM;
  if (!sid || !token || !from) return false;
  const res = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${sid}/Messages.json`, {
    method: "POST",
    headers: { Authorization: `Basic ${Buffer.from(`${sid}:${token}`).toString("base64")}`, "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ To: to, From: from, Body: body }),
  });
  return res.ok;
}

export const GET = cronJob("daily-reminders", async () => {
  const now = new Date();
  const today = now.toISOString().slice(0, 10);
  const people = Batch.parse(await cronRpc("cron_reminder_batch"));
  let reminded = 0, emails = 0, texts = 0, pushes = 0, held = 0;

  for (const p of people) {
    if (!p.items.length) continue;
    const mine = p.items.filter((i) => i.owner === "you");
    const soonest = mine.map((i) => i.due_date).sort()[0];
    const daytime = isDaytime(p.state, now);
    let delivered = false;

    if (p.remind_email && p.email && emailConfigured()) {
      const e = reminderEmail(p.name, p.items.slice(0, 20).map((i) => ({ caseTitle: i.case_title ?? "Your case", title: i.title, due: short(i.due_date), owner: i.owner, days: daysUntil(i.due_date, today) })));
      const r = await sendEmail(p.email, e.subject, e.text, e.html).catch(() => ({ ok: false }));
      if (r.ok) { delivered = true; emails++; }
    }

    if (p.sms_ok && p.phone) {
      if (daytime) {
        const body = `Take it back: ${mine.length ? `you have ${mine.length} deadline${mine.length > 1 ? "s" : ""} coming up${soonest ? `, the first on ${short(soonest)}` : ""}.` : "a reply you were waiting for is overdue."} Details: ${SITE}/app Reply STOP to opt out, HELP for help.`;
        if (await sendText(p.phone, body).catch(() => false)) { delivered = true; texts++; }
      } else held++;
    }

    if (daytime && anyPushReady()) {
      const targets = await cronRpc<PushTargets>("cron_push_targets", { p_user: p.user_id });
      const n = Math.min(20, mine.length || p.items.length);
      const body = mine.length ? `You have ${n} deadline${n === 1 ? "" : "s"} coming up.` : "A reply you were waiting for is overdue.";
      const r = await sendPushToTargets(targets, { title: "Take it back", body, url: "/app/dates" });
      if (r.goneSubs.length || r.goneTokens.length) await cronRpc("cron_push_prune", { p_user: p.user_id, p_sub_ids: r.goneSubs, p_tokens: r.goneTokens });
      if (r.sent > 0) { delivered = true; pushes += r.sent; }
    }

    if (delivered) {
      reminded++;
      await cronRpc("cron_mark_reminded", { p_ids: p.items.map((i) => i.id) });
    }
  }
  return { people: people.length, reminded, emails, texts, pushes, textsHeld: held };
});
