import { test } from "vitest";
import assert from "node:assert/strict";
import { insuranceAppealWindow, normalizeInsurancePlanType } from "../lib/appealWindows.ts";

test("normalizeInsurancePlanType maps common plan labels", () => {
  assert.equal(normalizeInsurancePlanType("employer"), "employer");
  assert.equal(normalizeInsurancePlanType("ERISA"), "employer");
  assert.equal(normalizeInsurancePlanType("ACA Marketplace"), "aca_marketplace");
  assert.equal(normalizeInsurancePlanType("Medicare Advantage"), "medicare_advantage");
  assert.equal(normalizeInsurancePlanType("Original Medicare"), "medicare");
  assert.equal(normalizeInsurancePlanType("Medicaid"), "medicaid");
  assert.equal(normalizeInsurancePlanType("unknown"), null);
});

test("insuranceAppealWindow uses plan-type and state Medicaid defaults", () => {
  const received = "2026-03-01";
  const ma = insuranceAppealWindow(received, "medicare_advantage");
  assert.equal(ma.days, 65);
  assert.equal(ma.due, "2026-05-05");

  const medicare = insuranceAppealWindow(received, "medicare");
  assert.equal(medicare.days, 120);
  assert.equal(medicare.due, "2026-06-29");

  const medicaidState = insuranceAppealWindow(received, "medicaid", { medicaid_days: 30, medicaid_name: "AHCCCS" });
  assert.equal(medicaidState.days, 30);
  assert.equal(medicaidState.due, "2026-03-31");
  assert.match(medicaidState.note, /AHCCCS/);

  const medicaidDefault = insuranceAppealWindow(received, "medicaid");
  assert.equal(medicaidDefault.days, 90);
  assert.equal(medicaidDefault.due, "2026-05-30");

  const employer = insuranceAppealWindow(received, "employer");
  assert.equal(employer.days, 180);
  assert.equal(employer.due, "2026-08-28");

  const aca = insuranceAppealWindow(received, "aca_marketplace");
  assert.equal(aca.days, 180);
  assert.equal(aca.due, "2026-08-28");
});
