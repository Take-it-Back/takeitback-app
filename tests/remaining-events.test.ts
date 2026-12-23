import { test } from "vitest";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { EVENTS } from "../lib/product-events.ts";

const read = (path: string) => readFileSync(new URL(path, import.meta.url), "utf8");

test("event names stay on the shared list", () => {
  assert.equal(EVENTS.onboardingCompleted, "onboarding_completed");
  assert.equal(EVENTS.inviteSent, "invite_sent");
  assert.equal(EVENTS.feedbackSent, "feedback_sent");
});

test("onboarding_completed fires once, on the first health consent", () => {
  const src = read("../lib/actions.ts");
  const start = src.indexOf("export async function recordHealthConsent");
  const body = src.slice(start, src.indexOf("export async function withdrawHealthConsent"));
  assert.match(body, /health_consent_at/);
  assert.match(body, /if \(!before\?\.health_consent_at\) await serverTrack\("onboarding_completed"/);
});

test("invite_sent fires after a helper is added, without the helper email", () => {
  const src = read("../lib/actions.ts");
  const start = src.indexOf("export async function inviteHelper");
  const body = src.slice(start, src.indexOf("export async function removeHelper"));
  assert.match(body, /await serverTrack\("invite_sent", user\.id, \{ kind: "helper" \}\)/);
  assert.doesNotMatch(body, /serverTrack\([^)]*email/);
});

test("feedback_sent fires for a signed-in support request and omits the message", () => {
  const src = read("../lib/supportActions.ts");
  const start = src.indexOf("export async function createSupportTicket");
  const body = src.slice(start, src.indexOf("export async function replySupportTicket"));
  assert.match(body, /if \(user\) await serverTrack\("feedback_sent", user\.id/);
  assert.doesNotMatch(body, /serverTrack\([^)]*message/);
});
