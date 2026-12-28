import { test } from "vitest";
import assert from "node:assert/strict";
import { canRunBillingAction, validateBillingAction } from "../lib/adminBilling.ts";
import { adminLinks } from "../lib/adminNav.ts";

test("canRunBillingAction restricts billing writes to owner and admin roles", () => {
  assert.equal(canRunBillingAction("owner"), true);
  assert.equal(canRunBillingAction("admin"), true);
  assert.equal(canRunBillingAction("support"), false);
  assert.equal(canRunBillingAction("marketing"), false);
  assert.equal(canRunBillingAction("readonly"), false);
});

test("validateBillingAction enforces UUID, action, days, and audit reason", () => {
  const uid = "11111111-2222-3333-4444-555555555555";
  assert.equal(validateBillingAction({ userId: "bad", action: "extend", days: 30, reason: "comp" }).ok, false);
  assert.equal(validateBillingAction({ userId: uid, action: "extend", days: 0, reason: "comp" }).ok, false);
  assert.equal(validateBillingAction({ userId: uid, action: "extend", days: 400, reason: "comp" }).ok, false);
  assert.equal(validateBillingAction({ userId: uid, action: "cancel", reason: "no" }).ok, false);

  const okExtend = validateBillingAction({ userId: uid, action: "extend", days: 30, reason: "Customer support goodwill extension" });
  assert.equal(okExtend.ok, true);
  if (okExtend.ok) assert.equal(okExtend.days, 30);

  const okRefund = validateBillingAction({ userId: uid, action: "refund", reason: "Duplicate charge refund request" });
  assert.equal(okRefund.ok, true);
});

test("adminLinks exposes users, analytics, and compliance to authorized roles", () => {
  const ownerHrefs = adminLinks("owner").map((l) => l.href);
  assert.ok(ownerHrefs.includes("/app/admin/users"));
  assert.ok(ownerHrefs.includes("/app/admin/analytics"));
  assert.ok(ownerHrefs.includes("/app/admin/compliance"));
  assert.ok(ownerHrefs.includes("/app/admin/billing"));

  const mktHrefs = adminLinks("marketing").map((l) => l.href);
  assert.ok(mktHrefs.includes("/app/admin/analytics"));
  assert.ok(!mktHrefs.includes("/app/admin/users"));
  assert.ok(!mktHrefs.includes("/app/admin/compliance"));
});

test("support cannot run billing writes", () => {
  assert.equal(canRunBillingAction("support"), false);
});
