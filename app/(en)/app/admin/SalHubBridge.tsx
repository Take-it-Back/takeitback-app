"use client";

import { useEffect } from "react";
import { usePathname, useRouter } from "next/navigation";

const HUB_ORIGIN = "https://admin.squaredawaylabs.com";
const PROTOCOL = "sal-hub-v1";

function isEmbedded(): boolean {
  try {
    return typeof window !== "undefined" && window.parent !== window;
  } catch {
    return false;
  }
}

function postToHub(payload: Record<string, unknown>) {
  if (!isEmbedded()) return;
  try {
    window.parent.postMessage({ protocol: PROTOCOL, ...payload }, HUB_ORIGIN);
  } catch {
    // Ignore cross-origin postMessage failures when not hosted by SAL Hub.
  }
}

function isSafeRelativePath(path: unknown): path is string {
  if (typeof path !== "string" || !path.startsWith("/") || path.startsWith("//") || path.includes("://")) {
    return false;
  }
  try {
    const resolved = new URL(path, window.location.origin);
    return resolved.origin === window.location.origin;
  } catch {
    return false;
  }
}

export default function SalHubBridge({ sessionExpired = false, badges }: { sessionExpired?: boolean; badges?: { openSupport?: number; recentErrors?: number } }) {
  const pathname = usePathname();
  const router = useRouter();

  useEffect(() => {
    if (!isEmbedded()) return;

    const currentPath = () => window.location.pathname + window.location.search;
    postToHub({ type: "ready", path: currentPath() });

    const emitRoute = () => {
      postToHub({ type: "route", path: currentPath(), title: document.title });
    };

    const onMessage = (event: MessageEvent) => {
      if (event.origin !== HUB_ORIGIN) return;
      const data = event.data;
      if (!data || typeof data !== "object" || data.protocol !== PROTOCOL) return;

      if (data.type === "navigate" && isSafeRelativePath(data.path)) {
        const resolved = new URL(data.path, window.location.origin);
        router.push(resolved.pathname + resolved.search + resolved.hash);
      } else if (data.type === "refresh") {
        window.location.reload();
      } else if (data.type === "theme" && (data.theme === "light" || data.theme === "dark")) {
        document.documentElement.dataset.theme = data.theme;
      }
    };

    window.addEventListener("message", onMessage);
    window.addEventListener("popstate", emitRoute);
    window.addEventListener("hashchange", emitRoute);

    return () => {
      window.removeEventListener("message", onMessage);
      window.removeEventListener("popstate", emitRoute);
      window.removeEventListener("hashchange", emitRoute);
    };
  }, [router]);

  useEffect(() => {
    if (!isEmbedded()) return;
    const fullPath = window.location.pathname + window.location.search;
    postToHub({ type: "route", path: fullPath, title: document.title });
    if (badges) postToHub({ type: "badges", openSupport: badges.openSupport ?? 0, recentErrors: badges.recentErrors ?? 0 });
    if (sessionExpired || /\/(login|sign-in|signin)(\/|$)/i.test(pathname ?? "")) {
      postToHub({ type: "session_expired" });
    }
  }, [pathname, sessionExpired, badges]);

  return null;
}
