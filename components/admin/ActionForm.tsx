"use client";

import { useRef, useState, useTransition } from "react";

export default function ActionForm({
  action,
  children,
  submitLabel,
  danger,
  confirm,
}: {
  action: (formData: FormData) => Promise<{ ok: boolean; message: string }>;
  children: React.ReactNode;
  submitLabel: string;
  danger?: boolean;
  confirm?: string;
}) {
  const formRef = useRef<HTMLFormElement>(null);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, start] = useTransition();
  const [armed, setArmed] = useState(false);
  return (
    <form
      ref={formRef}
      className="admin-stack"
      onSubmit={(e) => {
        e.preventDefault();
        if (confirm && !armed) {
          setArmed(true);
          setMsg({ ok: false, text: confirm });
          return;
        }
        const fd = new FormData(e.currentTarget);
        start(async () => {
          try {
            const res = await action(fd);
            setMsg({ ok: res.ok, text: res.message });
            if (res.ok) {
              formRef.current?.reset();
              setArmed(false);
            }
          } catch (err) {
            setMsg({ ok: false, text: err instanceof Error ? err.message : "That did not save." });
          }
        });
      }}
    >
      {children}
      <button type="submit" className={`admin-btn ${danger ? "danger" : "primary"}`} disabled={pending}>
        {pending ? "Saving" : armed && confirm ? "Confirm" : submitLabel}
      </button>
      {msg ? <p className={msg.ok ? "admin-muted" : "admin-error"} role="status">{msg.text}</p> : null}
    </form>
  );
}
