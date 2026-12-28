"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

export default function AdminDrawer({
  title,
  titleId,
  closeHref,
  children,
}: {
  title: string;
  titleId: string;
  closeHref: string;
  children: React.ReactNode;
}) {
  const router = useRouter();
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") router.push(closeHref);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [closeHref, router]);

  return (
    <>
      <a className="admin-drawer-back" href={closeHref} aria-label={`Close ${title}`} />
      <aside className="admin-drawer" role="dialog" aria-modal="true" aria-labelledby={titleId}>
        <div className="admin-row" style={{ justifyContent: "space-between" }}>
          <h2 id={titleId} style={{ margin: 0 }}>{title}</h2>
          <a className="admin-btn" href={closeHref}>Close</a>
        </div>
        {children}
      </aside>
    </>
  );
}
