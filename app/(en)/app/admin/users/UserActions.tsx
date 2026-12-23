"use client";

import { useState, useTransition } from "react";
import { runAdminBillingAction } from "./actions";

export default function UserActions({
  userId,
  stripeSubId,
  stripeCustomerId,
  stripeReady,
}: {
  userId: string;
  stripeSubId: string | null;
  stripeCustomerId: string | null;
  stripeReady: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [action, setAction] = useState<"extend" | "cancel" | "refund">("extend");
  const [days, setDays] = useState("30");
  const [reason, setReason] = useState("");
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, start] = useTransition();

  function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData();
    fd.set("userId", userId);
    fd.set("action", action);
    if (action === "extend") fd.set("days", days);
    fd.set("reason", reason);
    if (stripeSubId) fd.set("stripeSubId", stripeSubId);
    if (stripeCustomerId) fd.set("stripeCustomerId", stripeCustomerId);
    start(async () => {
      const res = await runAdminBillingAction(fd);
      setMsg({ ok: res.ok, text: res.message });
      if (res.ok) setReason("");
    });
  }

  if (!open) {
    return (
      <button type="button" className="btn ghost small" onClick={() => setOpen(true)}>
        Billing action
      </button>
    );
  }

  return (
    <form onSubmit={submit} className="stack g8" style={{ minWidth: 220 }}>
      <div className="row g8">
        <select value={action} onChange={(e) => setAction(e.target.value as "extend" | "cancel" | "refund")} aria-label="Billing action">
          <option value="extend">Extend access</option>
          <option value="cancel">Cancel plan</option>
          <option value="refund" disabled={!stripeReady || !stripeCustomerId}>
            Refund latest Stripe charge{!stripeReady ? " (Stripe off)" : ""}
          </option>
        </select>
        {action === "extend" && (
          <input type="number" min={1} max={365} value={days} onChange={(e) => setDays(e.target.value)} style={{ width: 72 }} aria-label="Days to extend" />
        )}
      </div>
      <input
        type="text"
        required
        minLength={3}
        maxLength={300}
        placeholder="Audit reason (required)"
        value={reason}
        onChange={(e) => setReason(e.target.value)}
      />
      <div className="row g8">
        <button type="submit" className="btn small" disabled={pending}>
          {pending ? "Saving..." : "Apply"}
        </button>
        <button type="button" className="btn ghost small" onClick={() => setOpen(false)}>
          Close
        </button>
      </div>
      {msg && <p className="small" style={{ margin: 0, color: msg.ok ? "#166534" : "#b91c1c" }}>{msg.text}</p>}
    </form>
  );
}
