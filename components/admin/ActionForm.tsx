"use client";

import { useState, useTransition } from "react";

export default function ActionForm({
  action,
  children,
  submitLabel,
  danger,
}: {
  action: (formData: FormData) => Promise<{ ok: boolean; message: string }>;
  children: React.ReactNode;
  submitLabel: string;
  danger?: boolean;
}) {
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, start] = useTransition();
  return (
    <form
      className="admin-stack"
      onSubmit={(e) => {
        e.preventDefault();
        const fd = new FormData(e.currentTarget);
        start(async () => {
          const res = await action(fd);
          setMsg({ ok: res.ok, text: res.message });
        });
      }}
    >
      {children}
      <button type="submit" className={`admin-btn ${danger ? "danger" : "primary"}`} disabled={pending}>
        {pending ? "Saving" : submitLabel}
      </button>
      {msg ? <p className={msg.ok ? "admin-muted" : "admin-error"} role="status">{msg.text}</p> : null}
    </form>
  );
}
