import { readableText } from "@/lib/readable";

function label(key: string) {
  return key.replace(/_/g, " ");
}

export { readableText };

export default function ReadableValue({ value }: { value: unknown }) {
  if (value === null || value === undefined || value === "") return <span>None</span>;
  if (typeof value === "boolean") return <span>{value ? "Yes" : "No"}</span>;
  if (typeof value === "string" && /^https?:\/\//.test(value)) {
    return <a href={value} target="_blank" rel="noopener noreferrer">Source</a>;
  }
  if (typeof value === "string" || typeof value === "number") return <span>{String(value)}</span>;
  if (Array.isArray(value)) {
    if (!value.length) return <span>None</span>;
    if (value.every((v) => typeof v === "string" && /^https?:\/\//.test(v))) {
      return (
        <ul className="admin-plain-list">
          {value.map((v) => (
            <li key={String(v)}><a href={String(v)} target="_blank" rel="noopener noreferrer">{String(v)}</a></li>
          ))}
        </ul>
      );
    }
    if (value.every((v) => typeof v !== "object" || v === null)) {
      return <span>{value.map(readableText).join(", ")}</span>;
    }
    return (
      <ul className="admin-plain-list">
        {value.map((v, i) => <li key={i}><ReadableValue value={v} /></li>)}
      </ul>
    );
  }
  if (typeof value === "object") {
    return (
      <div className="admin-stack" style={{ gap: 8 }}>
        {Object.entries(value as Record<string, unknown>).map(([k, v]) => (
          <div key={k}>
            <strong>{label(k)}</strong>
            <div><ReadableValue value={v} /></div>
          </div>
        ))}
      </div>
    );
  }
  return <span>None</span>;
}
