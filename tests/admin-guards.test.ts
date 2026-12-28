import { test } from "vitest";
import assert from "node:assert/strict";
import { canRefundSend, canRetrySend, sendWasRefunded } from "../lib/sendGuards.ts";
import { complimentaryExpired } from "../lib/compAccess.ts";
import { plainError } from "../lib/plainError.ts";
import { nextRunLabel, pgCronLabel, pgScheduleLabel } from "../lib/adminJobs.ts";
import { readFileSync } from "node:fs";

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

test("a quarter-hour job returns the next future slot", () => {
  const onSlot = new Date("2026-12-28T18:15:00.000Z");
  const label = nextRunLabel("release-stuck-scans", onSlot);
  assert.notEqual(label, onSlot.toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit", timeZone: "America/New_York" }) + " ET");
  const after = new Date("2026-12-28T18:15:01.000Z");
  assert.equal(nextRunLabel("release-stuck-scans", after), nextRunLabel("release-stuck-scans", onSlot));
});

test("database job names and today's Eastern schedule are readable", () => {
  assert.equal(pgCronLabel("release-stuck-scans"), "Release stuck scans (database)");
  assert.equal(pgCronLabel("uptime-monitor"), "Uptime monitor (database)");
  const winter = pgScheduleLabel("30 18 * * *", new Date("2026-01-15T12:00:00.000Z"));
  const summer = pgScheduleLabel("30 18 * * *", new Date("2026-07-15T12:00:00.000Z"));
  assert.equal(winter, "Daily at 1:30 PM ET");
  assert.equal(summer, "Daily at 2:30 PM ET");
});

test("support reply claim treats only a duplicate key as already sent", () => {
  const src = readFileSync(new URL("../lib/adminOpsExecute.ts", import.meta.url), "utf8");
  assert.match(src, /claimErr\?\.code === "23505"/);
  assert.match(src, /reply email could not be claimed/);
});
