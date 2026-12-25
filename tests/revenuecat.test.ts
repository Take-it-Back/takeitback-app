import { test } from "vitest";
import assert from "node:assert/strict";
import { mapRevenueCatEvent, verifyRevenueCatAuth } from "../lib/revenuecat.ts";

const USER_ID = "11111111-2222-3333-4444-555555555555";

test("verifyRevenueCatAuth accepts raw and Bearer tokens and rejects mismatches", () => {
  assert.equal(verifyRevenueCatAuth("Bearer super-secret-token-1234", "super-secret-token-1234"), true);
  assert.equal(verifyRevenueCatAuth("super-secret-token-1234", "super-secret-token-1234"), true);
  assert.equal(verifyRevenueCatAuth("Bearer wrong-token", "super-secret-token-1234"), false);
  assert.equal(verifyRevenueCatAuth(null, "super-secret-token-1234"), false);
  assert.equal(verifyRevenueCatAuth("Bearer super-secret-token-1234", undefined), false);
});

test("mapRevenueCatEvent maps App Store trial purchase and Play Store annual renewal", () => {
  const trial = mapRevenueCatEvent({
    type: "INITIAL_PURCHASE",
    app_user_id: USER_ID,
    store: "APP_STORE",
    period_type: "TRIAL",
    product_id: "takeitback_premium_monthly",
    original_transaction_id: "tx_apple_1",
    expiration_at_ms: 1800000000000,
    event_timestamp_ms: 1790000000000,
  });
  assert.equal(trial.action, "apply");
  if (trial.action === "apply") {
    assert.equal(trial.store, "apple");
    assert.equal(trial.status, "trialing");
    assert.equal(trial.interval, "month");
    assert.equal(trial.txId, "tx_apple_1");
  }

  const play = mapRevenueCatEvent({
    type: "RENEWAL",
    app_user_id: "$RCAnonymousID:abc",
    aliases: [USER_ID.toUpperCase()],
    store: "PLAY_STORE",
    period_type: "NORMAL",
    product_id: "takeitback_premium_yearly",
    transaction_id: "gpa.1234",
    expiration_at_ms: 1830000000000,
    event_timestamp_ms: 1795000000000,
  });
  assert.equal(play.action, "apply");
  if (play.action === "apply") {
    assert.equal(play.store, "google");
    assert.equal(play.userId, USER_ID);
    assert.equal(play.status, "active");
    assert.equal(play.interval, "year");
    assert.equal(play.txId, "gpa.1234");
  }
});

test("mapRevenueCatEvent handles billing issue, expiration, and ignored events", () => {
  const issue = mapRevenueCatEvent({ type: "BILLING_ISSUE", app_user_id: USER_ID, store: "APP_STORE" });
  assert.equal(issue.action, "apply");
  if (issue.action === "apply") assert.equal(issue.status, "past_due");

  const expired = mapRevenueCatEvent({ type: "EXPIRATION", app_user_id: USER_ID, store: "PLAY_STORE" });
  assert.equal(expired.action, "apply");
  if (expired.action === "apply") assert.equal(expired.status, "canceled");

  assert.deepEqual(mapRevenueCatEvent({ type: "TEST" }), { action: "ignore", reason: "TEST" });
  assert.deepEqual(mapRevenueCatEvent({ type: "INITIAL_PURCHASE", app_user_id: "not-a-uuid" }), { action: "ignore", reason: "no app user" });
});
