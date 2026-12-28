import { test } from "vitest";
import assert from "node:assert/strict";
import { canRefundSend, canRetrySend, sendWasRefunded } from "../lib/sendGuards.ts";
import { complimentaryExpired } from "../lib/compAccess.ts";
import { plainError } from "../lib/plainError.ts";

test("retry is only for a failed paid send that was not refunded", () => {
  assert.equal(canRetrySend({ status: "failed", stripe_session: "cs_1" }), true);
  assert.equal(canRetrySend({ status: "paid", stripe_session: "cs_1" }), false);
  assert.equal(canRetrySend({ status: "failed", stripe_session: "cs_1", refunded_at: "2026-12-28T00:00:00Z" }), false);
  assert.equal(canRetrySend({ status: "failed" }), false);
});

test("refund is only for a failed send that is not already refunded", () => {
  assert.equal(canRefundSend({ status: "failed" }), true);
  assert.equal(canRefundSend({ status: "paid" }), false);
  assert.equal(canRefundSend({ status: "failed", refunded_at: "2026-12-28T00:00:00Z" }), false);
  assert.equal(sendWasRefunded({ refunded_at: null }, true), true);
});

test("complimentary Premium expires at current_period_end", () => {
  assert.equal(complimentaryExpired("premium", null, "2026-12-01T00:00:00Z", new Date("2026-12-28T00:00:00Z")), true);
  assert.equal(complimentaryExpired("premium", null, "2027-01-01T00:00:00Z", new Date("2026-12-28T00:00:00Z")), false);
  assert.equal(complimentaryExpired("premium", "stripe", "2026-12-01T00:00:00Z", new Date("2026-12-28T00:00:00Z")), false);
});

test("AI errors show the inner message", () => {
  assert.equal(plainError('400 {"type":"error","error":{"message":"The document reader timed out"}}'), "The document reader timed out");
});
