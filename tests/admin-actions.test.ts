import { test } from "vitest";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const sql = readFileSync(new URL("../supabase/migrations/20261228190000_admin_portal_rebuild.sql", import.meta.url), "utf8");

test("new admin mutations check a role and write the audit log", () => {
  for (const fn of ["admin_user_suspend", "admin_release_stuck", "admin_note_add", "admin_roadmap_save", "admin_settings_save", "admin_announcement_save"]) {
    assert.match(sql, new RegExp(`function public\\.${fn}`));
  }
  assert.match(sql, /admin_require_role/);
  assert.match(sql, /admin_log/);
});

test("rebuild migration does not turn admin 2FA back on", () => {
  assert.equal(/aal2/.test(sql), false);
});

test("read-only role is excluded from write functions", () => {
  assert.match(sql, /admin_user_suspend[\s\S]*array\['owner', 'admin'\]/);
  assert.match(sql, /admin_release_stuck[\s\S]*array\['owner', 'admin', 'support'\]/);
});
