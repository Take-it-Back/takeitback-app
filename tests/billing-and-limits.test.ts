import { test } from "vitest";
import assert from "node:assert/strict";
import type { SupabaseClient } from "@supabase/supabase-js";
import { PRICES, YEARLY_SAVES, TRIAL_DAYS, FREE_SCANS_PER_MONTH, CASE_PASS, isPremiumStatus, renewalTerms } from "../lib/planRules.ts";
import { consumeAiQuota, logError, recordAiCall } from "../lib/limits.ts";

test("pricing constants stay consistent", () => {
  assert.equal(PRICES.monthly.amount, 1499);
  assert.equal(PRICES.yearly.amount, 5900);
  assert.equal(YEARLY_SAVES, 67);
  assert.equal(TRIAL_DAYS, 7);
  assert.equal(FREE_SCANS_PER_MONTH, 1);
  assert.equal(CASE_PASS.amount, 2499);
  assert.equal(CASE_PASS.days, 60);
});

test("renewalTerms reflects trial eligibility and free referral months", () => {
  const fixed = new Date("2026-12-23T12:00:00Z");
  const yearlyTrial = renewalTerms("yearly", true, fixed, 0);
  assert.match(yearlyTrial, /Free for 7 days, then \$59 a year/);
  assert.match(yearlyTrial, /December 30, 2026/);

  const monthlyNoTrial = renewalTerms("monthly", true, fixed, 0);
  assert.match(monthlyNoTrial, /\$14\.99 a month, charged today/);

  const yearlyWithReferral = renewalTerms("yearly", false, fixed, 1);
  assert.match(yearlyWithReferral, /Free for 30 days, then \$59 a year/);
});

test("isPremiumStatus treats active, trialing, and past_due premium profiles as premium", () => {
  for (const status of ["active", "trialing", "past_due"]) {
    assert.equal(isPremiumStatus("premium", status), true, `expected premium for status ${status}`);
  }
  for (const status of ["canceled", "unpaid", null, undefined]) {
    assert.equal(isPremiumStatus("premium", status), false, `expected non-premium for status ${status}`);
  }
  assert.equal(isPremiumStatus("free", "active"), false);
  assert.equal(isPremiumStatus(null, "active"), false);
});

test("consumeAiQuota allows requests under the hourly cap and blocks at the cap", async () => {
  let inserted = 0;
  const makeClient = (count: number) =>
    ({
      from: () => ({
        select: () => ({
          eq: () => ({
            eq: () => ({
              gte: async () => ({ count }),
            }),
          }),
        }),
        insert: async () => {
          inserted++;
          return { error: null };
        },
      }),
    }) as unknown as SupabaseClient;

  const ok = await consumeAiQuota(makeClient(19), "u1", "analyze");
  assert.equal(ok.ok, true);
  assert.equal(inserted, 1);

  const blocked = await consumeAiQuota(makeClient(20), "u1", "analyze");
  assert.equal(blocked.ok, false);
  assert.equal(inserted, 1);
});

test("logError and recordAiCall never throw when database insert fails", async () => {
  const broken = {
    from: () => ({
      insert: async () => {
        throw new Error("db unavailable");
      },
    }),
  } as unknown as SupabaseClient;

  await assert.doesNotReject(() => logError(broken, "analyze", new Error("boom"), "/app"));
  await assert.doesNotReject(() => recordAiCall(broken, "u1", "analyze", { _usage: { model: "claude", input: 10, output: 5 } }));
});

test("consumeAiQuota prefers atomic consume_ai_quota RPC when available", async () => {
  const calls: Array<{ fn: string; args: Record<string, unknown> }> = [];
  const makeRpcClient = (allowed: boolean) =>
    ({
      rpc: async (fn: string, args: Record<string, unknown>) => {
        calls.push({ fn, args });
        return { data: allowed, error: null };
      },
    }) as unknown as SupabaseClient;

  const ok = await consumeAiQuota(makeRpcClient(true), "u1", "analyze");
  assert.equal(ok.ok, true);
  assert.deepEqual(calls[0], { fn: "consume_ai_quota", args: { p_kind: "analyze", p_limit: 20 } });

  const blocked = await consumeAiQuota(makeRpcClient(false), "u1", "letter");
  assert.equal(blocked.ok, false);
  assert.deepEqual(calls[1], { fn: "consume_ai_quota", args: { p_kind: "letter", p_limit: 40 } });
});
