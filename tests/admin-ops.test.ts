import { test } from "vitest";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { isAdminOp, isManualJob } from "../lib/adminOpsAllow.ts";

const sql = readFileSync(new URL("../supabase/migrations/20261228200000_admin_operations_and_health.sql", import.meta.url), "utf8");

test("admin operations allowlist rejects unknown names", () => {
  assert.equal(isAdminOp("status"), true);
  assert.equal(isAdminOp("billing_refund"), true);
  assert.equal(isAdminOp("drop_table"), false);
  assert.equal(isManualJob("data-retention"), false);
  assert.equal(isManualJob("uptime"), true);
});

test("follow-up migration removes the fake send retry and keeps 2FA off", () => {
  assert.match(sql, /drop function if exists public\.admin_retry_send/);
  assert.equal(/aal2/.test(sql), false);
  assert.match(sql, /interval '15 minutes'/);
  assert.match(sql, /status = 'open'/);
});
