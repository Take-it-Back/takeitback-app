import { WaitingOn } from "@/components/admin/AdminBits";
import type { IntegrationRead } from "@/lib/integrationStatus";

const LABELS: Record<string, string> = {
  stripe: "Stripe",
  resend: "Resend email",
  cron: "Cron secret",
  billing: "Billing secret",
  anthropic: "AI reading",
  vapid: "Browser push",
  lob: "Certified mail",
  telnyx: "Fax",
  apple: "Apple app id",
};

export function IntegrationWait({ status, keys }: { status: IntegrationRead; keys: (keyof typeof LABELS)[] }) {
  if (!status.checked) return <p className="admin-wait">The status could not be checked.</p>;
  return (
    <>
      {keys.filter((k) => !status[k as keyof typeof status]).map((k) => (
        <WaitingOn key={k} what={`${LABELS[k]} key`} who="owner" />
      ))}
    </>
  );
}

export function IntegrationList({ status }: { status: IntegrationRead }) {
  if (!status.checked) return <p className="admin-wait">The status could not be checked.</p>;
  return (
    <>
      {(Object.keys(LABELS) as (keyof typeof LABELS)[]).map((k) => (
        <div key={k} className="admin-row" style={{ justifyContent: "space-between", padding: "6px 0" }}>
          <span>{LABELS[k]}</span>
          <span>{status[k as keyof typeof status] ? "On" : "Waiting on key"}</span>
        </div>
      ))}
    </>
  );
}
