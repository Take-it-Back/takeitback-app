import { test } from "vitest";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { isNetworkError, pendingFromFiles, filesFromPending } from "../lib/offlineScan.ts";

test("isNetworkError catches dropped connections and ignores normal rejections", () => {
  assert.equal(isNetworkError(new Error("Failed to fetch")), true);
  assert.equal(isNetworkError(new TypeError("Load failed")), true);
  assert.equal(isNetworkError(new Error("network error")), true);
  assert.equal(isNetworkError(new Error("Free includes 1 scan a month."), true), false);
  assert.equal(isNetworkError(new Error("Couldn't create the case."), true), false);
  assert.equal(isNetworkError(new Error("anything"), false), true);
});

test("pending scan keeps file names, types, and answers", async () => {
  const file = new File([new Uint8Array([1, 2, 3])], "bill.jpg", { type: "image/jpeg" });
  const pending = pendingFromFiles({
    userId: "user-1",
    kind: "medical",
    state: "Pennsylvania",
    insured: "yes",
    paid: "no",
    received: "2026-12-01",
    caseId: null,
    savedAt: 1,
  }, [file]);
  assert.equal(pending.files[0].name, "bill.jpg");
  assert.equal(pending.files[0].type, "image/jpeg");
  assert.equal(pending.kind, "medical");
  const restored = filesFromPending(pending);
  assert.equal(restored[0].name, "bill.jpg");
  assert.equal(restored[0].type, "image/jpeg");
  assert.equal(await restored[0].arrayBuffer().then((b) => b.byteLength), 3);
});

test("browser monitoring loads after the page is idle, not during the first view", () => {
  const src = readFileSync(new URL("../instrumentation-client.ts", import.meta.url), "utf8");
  assert.match(src, /import\("@sentry\/nextjs"\)/);
  assert.match(src, /import\("posthog-js"\)/);
  assert.doesNotMatch(src, /^import \* as Sentry/m);
  assert.doesNotMatch(src, /^import posthog/m);
  assert.match(src, /requestIdleCallback/);
});

test("scan flow saves and retries a dropped connection", () => {
  const src = readFileSync(new URL("../app/(en)/app/scan/ScanFlow.tsx", import.meta.url), "utf8");
  assert.match(src, /savePendingScan/);
  assert.match(src, /addEventListener\("online"/);
  assert.match(src, /loadPendingScan/);
  assert.doesNotMatch(src, /[\u2013\u2014]/);
});
