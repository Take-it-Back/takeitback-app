const ET = "America/New_York";

export function formatWhen(iso: string | null | undefined): string {
  if (!iso) return "None";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "None";
  const date = d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: ET });
  const time = d.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", timeZone: ET });
  return `${date}, ${time} ET`;
}

export function formatDay(iso: string | null | undefined): string {
  if (!iso) return "None";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "None";
  return d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: ET });
}

export function moneyCents(cents: number | null | undefined): string {
  const n = Number(cents ?? 0);
  if (!Number.isFinite(n)) return "$0";
  return (n / 100).toLocaleString("en-US", { style: "currency", currency: "USD" });
}

export function moneyDollars(n: number | null | undefined): string {
  const v = Number(n ?? 0);
  if (!Number.isFinite(v)) return "$0";
  return v.toLocaleString("en-US", { style: "currency", currency: "USD", maximumFractionDigits: v % 1 ? 2 : 0 });
}

export function shortId(id: string | null | undefined): string {
  return id ? id.slice(0, 8) : "";
}

export function display(value: unknown, fallback = "None"): string {
  if (value === null || value === undefined || value === "") return fallback;
  if (typeof value === "number" && !Number.isFinite(value)) return fallback;
  return String(value);
}

export function planLabel(plan: string | null | undefined, status: string | null | undefined): string {
  if (plan === "premium") {
    if (status === "trialing") return "Trial";
    if (status === "past_due" || status === "unpaid") return "Past due";
    if (status === "canceled") return "Canceled";
    return "Premium";
  }
  if (status === "canceled") return "Canceled";
  return "Free";
}

export function statusTone(status: string | null | undefined): "ok" | "warn" | "bad" | "muted" {
  const s = (status || "").toLowerCase();
  if (["active", "premium", "sent", "done", "won", "settled", "closed"].includes(s)) return "ok";
  if (["trialing", "trial", "waiting", "your_move", "analyzing", "open"].includes(s)) return "warn";
  if (["past_due", "unpaid", "canceled", "suspended", "needs_help", "failed", "stuck"].includes(s)) return "bad";
  return "muted";
}
