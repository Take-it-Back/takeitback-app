import { test } from "node:test";
import assert from "node:assert/strict";
import { adminHostRedirect, isAdminHost } from "../lib/adminHost.ts";
import { adminLinks, isAdminLinkActive, SUPPORT_VIEW_ROLES, SUPPORT_WRITE_ROLES } from "../lib/adminNav.ts";

const ROLES = ["owner", "admin", "support", "marketing", "readonly"] as const;

test("admin host serves admin pages, sign-in and sign-out", () => {
  for (const p of ["/app/admin", "/app/admin/support", "/app/admin/support/123", "/login", "/auth/signout", "/auth/callback"]) assert.equal(adminHostRedirect(p), null, p);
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
test("every admin link is absolute and stays put on the admin host", () => {
  for (const role of ROLES) for (const l of adminLinks(role)) {
    assert.match(l.href, /^\/app\/admin(\/[a-z]+)?$/);
    assert.equal(adminHostRedirect(l.href), null);
  }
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
