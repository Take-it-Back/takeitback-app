export function BarChart({
  title,
  rows,
  valueLabel = "Count",
}: {
  title: string;
  rows: { label: string; value: number }[];
  valueLabel?: string;
}) {
  const max = Math.max(1, ...rows.map((r) => r.value));
  if (!rows.length || rows.every((r) => r.value === 0)) {
    return (
      <section className="admin-card">
        <h2>{title}</h2>
        <p className="admin-empty">No data yet</p>
      </section>
    );
  }
  return (
    <section className="admin-card">
      <h2>{title}</h2>
      <div className="admin-bars" role="img" aria-label={`${title}. ${valueLabel} from 0 to ${max}.`}>
        <div className="admin-bars-y" aria-hidden="true">
          <span>{max}</span>
          <span>{Math.round(max / 2)}</span>
          <span>0</span>
        </div>
        <div className="admin-bars-plot">
          {rows.map((r) => (
            <div key={r.label} className="admin-bars-col">
              <span className="admin-bars-val">{r.value}</span>
              <span className="admin-bars-bar" style={{ height: `${Math.max(4, (r.value / max) * 100)}%` }} />
              <span className="admin-bars-x">{r.label}</span>
            </div>
          ))}
        </div>
      </div>
      <p className="admin-muted">{valueLabel}. Highest bar is {max}.</p>
    </section>
  );
}

export function DayChart({
  title,
  points,
}: {
  title: string;
  points: { date: string; value: number }[];
}) {
  const max = Math.max(1, ...points.map((p) => p.value));
  if (!points.length) {
    return (
      <section className="admin-card">
        <h2>{title}</h2>
        <p className="admin-empty">No data yet</p>
      </section>
    );
  }
  const first = points[0]?.date;
  const mid = points[Math.floor(points.length / 2)]?.date;
  const last = points[points.length - 1]?.date;
  return (
    <section className="admin-card">
      <h2>{title}</h2>
      <div className="admin-bars" role="img" aria-label={`${title}. Signups from 0 to ${max}.`}>
        <div className="admin-bars-y" aria-hidden="true">
          <span>{max}</span>
          <span>{Math.round(max / 2)}</span>
          <span>0</span>
        </div>
        <div className="admin-chart labeled">
          {points.map((p) => (
            <span key={p.date} title={`${p.date}: ${p.value}`} style={{ height: `${Math.max(4, (p.value / max) * 100)}%` }} />
          ))}
        </div>
      </div>
      <div className="admin-chart-x">
        <span>{first}</span>
        <span>{mid}</span>
        <span>{last}</span>
      </div>
      <p className="admin-muted">Signups per day. Vertical axis runs from 0 to {max}.</p>
    </section>
  );
}
