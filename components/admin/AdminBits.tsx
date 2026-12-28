import { statusTone } from "@/lib/adminFormat";

export function Pill({ children, status }: { children: React.ReactNode; status?: string | null }) {
  return <span className={`admin-pill ${statusTone(status)}`}>{children}</span>;
}

export function WaitingOn({ what, who }: { what: string; who: string }) {
  return <p className="admin-wait">Waiting on: {what} ({who})</p>;
}

export function Empty({ children }: { children: React.ReactNode }) {
  return <p className="admin-empty">{children}</p>;
}

export function LoadError({ what, retryHref }: { what: string; retryHref: string }) {
  return (
    <p className="admin-error" role="alert">
      Could not load {what}. <a href={retryHref}>Retry</a>
    </p>
  );
}

export function MissingMigration() {
  return <WaitingOn what="the admin portal database update" who="owner, apply the new migration" />;
}

export function PageHead({ title, purpose, action }: { title: string; purpose: string; action?: React.ReactNode }) {
  return (
    <div className="admin-page-head">
      <div>
        <h1>{title}</h1>
        <p>{purpose}</p>
      </div>
      {action}
    </div>
  );
}

export function Kpi({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <div className="admin-kpi">
      <div className="label">{label}</div>
      <div className="value">{value}</div>
      {sub ? <div className="sub">{sub}</div> : null}
    </div>
  );
}

export function ActionRow({
  title,
  danger,
  group,
  children,
}: {
  title: string;
  danger?: boolean;
  group?: string;
  children: React.ReactNode;
}) {
  return (
    <details className={`admin-action${danger ? " is-danger" : ""}`} name={group}>
      <summary>{title}</summary>
      <div className="admin-action-panel">{children}</div>
    </details>
  );
}
