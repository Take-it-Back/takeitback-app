import Link from "next/link";

export default function AdminTabs({
  label,
  tabs,
  current,
}: {
  label: string;
  tabs: { href: string; label: string }[];
  current: string;
}) {
  return (
    <div className="admin-tabs" role="tablist" aria-label={label}>
      {tabs.map((tab) => (
        <Link key={tab.href} role="tab" aria-selected={tab.href === current} className={`admin-tab${tab.href === current ? " on" : ""}`} href={tab.href}>
          {tab.label}
        </Link>
      ))}
    </div>
  );
}
