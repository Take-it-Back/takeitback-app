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

function readableDate(iso: string) {
  const d = new Date(`${iso}T12:00:00Z`);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
}

export function DayChart({
  title,
  points,
}: {
  title: string;
  points: { date: string; value: number }[];
}) {
  const peak = Math.max(0, ...points.map((p) => p.value));
  const max = Math.max(1, peak);
  const ticks = max === 1 ? [1, 0] : [max, Math.round(max / 2), 0].filter((tick, i, all) => all.indexOf(tick) === i);
  if (!points.length) {
    return (
      <section className="admin-card">
        <h2>{title}</h2>
        <p className="admin-empty">No data yet</p>
      </section>
    );
  }
  const first = readableDate(points[0].date);
  const mid = readableDate(points[Math.floor(points.length / 2)].date);
  const last = readableDate(points[points.length - 1].date);
  const labels = [first, mid !== first && mid !== last ? mid : null, last !== first ? last : null].filter(Boolean);
  return (
    <section className="admin-card">
      <h2>{title}</h2>
      <div className="admin-bars" role="img" aria-label={`${title}. Signups from 0 to ${max}.`}>
        <div className="admin-bars-y" aria-hidden="true">
          {ticks.map((tick) => <span key={tick}>{tick}</span>)}
        </div>
        <div className="admin-chart labeled">
          {points.map((p) => (
            <span key={p.date} title={`${readableDate(p.date)}: ${p.value}`} style={{ height: p.value === 0 ? 0 : `${(p.value / max) * 100}%`, maxWidth: points.length === 1 ? 48 : undefined, flex: points.length === 1 ? "0 0 48px" : 1 }} />
          ))}
        </div>
      </div>
      <div className="admin-chart-x">
        {labels.map((label) => <span key={label}>{label}</span>)}
      </div>
      <p className="admin-muted">Signups per day. Vertical axis runs from 0 to {max}.</p>
    </section>
  );
}
