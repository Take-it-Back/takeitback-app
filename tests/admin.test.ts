import { test } from "vitest";
import assert from "node:assert/strict";
import { adminHostRedirect, isAdminHost } from "../lib/adminHost.ts";
import { adminLinks, isAdminLinkActive, SUPPORT_VIEW_ROLES, SUPPORT_WRITE_ROLES, ADMIN_REDIRECTS } from "../lib/adminNav.ts";
import { formatWhen, display, planLabel } from "../lib/adminFormat.ts";
import { isAdminLocalPreview } from "../lib/adminPreview.ts";

const ROLES = ["owner", "admin", "support", "marketing", "readonly"] as const;

test("admin host serves admin pages, sign-in and sign-out", () => {
  for (const p of ["/app/admin", "/app/admin/support", "/app/admin/support/123", "/app/admin/cases", "/login", "/auth/signout", "/auth/callback"]) assert.equal(adminHostRedirect(p), null, p);
});
test("admin host opens the overview at / and /app", () => {
  assert.equal(adminHostRedirect("/"), "/app/admin");
  assert.equal(adminHostRedirect("/app"), "/app/admin");
});
test("customer pages go to the app host, never under /app/admin", () => {
  for (const p of ["/app/cases", "/app/dates", "/app/you", "/app/support", "/app/administrator"]) assert.equal(adminHostRedirect(p), `https://app.takeitback.app${p}`);
  assert.equal(adminHostRedirect("/status"), "https://www.takeitback.app/status");
});
test("only the admin host counts as admin", () => {
  assert.equal(isAdminHost("admin.takeitback.app"), true);
  assert.equal(isAdminHost("app.takeitback.app"), false);
  assert.equal(isAdminHost(null), false);
});
test("every admin link stays put on the admin host", () => {
  for (const role of ROLES) for (const l of adminLinks(role)) {
    assert.match(l.href, /^\/app\/admin(\/[a-z]+)?$/);
    assert.equal(adminHostRedirect(l.href), null);
  }
});
test("sidebar keeps Take it Back sections as their own entries", () => {
  const hrefs = adminLinks("owner").map((l) => l.href);
  for (const href of ["/app/admin/cases", "/app/admin/letters", "/app/admin/sends", "/app/admin/rules", "/app/admin/compliance"]) {
    assert.ok(hrefs.includes(href), href);
  }
  assert.equal(hrefs.includes("/app/admin/operations"), false);
});
test("read-only admins can view support but not change it", () => {
  assert.equal(SUPPORT_VIEW_ROLES.includes("readonly"), true);
  assert.equal(SUPPORT_WRITE_ROLES.includes("readonly"), false);
  assert.equal(adminLinks("readonly").some((l) => l.href === "/app/admin/support"), true);
  assert.equal(adminLinks("marketing").some((l) => l.href === "/app/admin/support"), false);
});
test("only the open section is highlighted", () => {
  assert.equal(isAdminLinkActive("/app/admin", "/app/admin/support"), false);
  assert.equal(isAdminLinkActive("/app/admin/support", "/app/admin/support/123"), true);
});
test("legacy admin URLs still have a destination", () => {
  assert.equal(ADMIN_REDIRECTS["/app/admin/emails"], "/app/admin/communications");
  assert.equal(ADMIN_REDIRECTS["/app/admin/team"], "/app/admin/settings?view=team");
});
test("dates render in Eastern time and never show empty junk", () => {
  assert.match(formatWhen("2026-12-28T18:25:00.000Z"), /ET$/);
  assert.equal(display(null), "None");
  assert.equal(planLabel("premium", "trialing"), "Trial");
});
test("local preview stays off unless the flag is set outside production", () => {
  assert.equal(isAdminLocalPreview(), false);
});
test("needs-you count uses the same buckets on Overview and the top bar", async () => {
  const { needsYouCount } = await import("../lib/adminLabels.ts");
  assert.equal(needsYouCount({ open_support: 2, needs_help: 1, stuck: 1, past_due: 1, privacy_open: 1 }), 5);
});
test("nested rule notes never render as object Object", async () => {
  const { readableText } = await import("../lib/readable.ts");
  const text = readableText({ texting: { states: { Florida: "FTSA" } } });
  assert.equal(text.includes("[object Object]"), false);
  assert.match(text, /Florida/);
});
test("admin labels hide raw enums", async () => {
  const { actionLabel, sendMethodLabel, laneLabel } = await import("../lib/adminLabels.ts");
  assert.equal(actionLabel("billing_extend"), "Extended Premium access");
  assert.equal(sendMethodLabel("mail"), "Certified mail");
  assert.equal(laneLabel("now"), "Now");
});
