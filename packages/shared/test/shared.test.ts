import { describe, expect, it } from "vitest";
import { analyticsId, APP, DeadlineInput, EVENTS, isOlder, LetterRequest, MINIMUM_AGE } from "../src";

describe("isOlder", () => {
  it("catches older versions", () => {
    expect(isOlder("1.0.0", "1.0.1")).toBe(true);
    expect(isOlder("1.9", "1.10.0")).toBe(true);
  });
  it("lets same or newer through, and never blocks on bad input", () => {
    expect(isOlder("1.0", "1.0.0")).toBe(false);
    expect(isOlder("2.0.0", "1.9.9")).toBe(false);
    expect(isOlder("abc", "1.0.0")).toBe(false);
  });
});

describe("analytics", () => {
  it("uses the shared app name and never an email as the person id", () => {
    expect(APP).toBe("take-it-back");
    expect(analyticsId("3f1c")).toBe("take-it-back:3f1c");
  });
  it("has the standard event names", () => {
    expect(Object.values(EVENTS)).toEqual(expect.arrayContaining(["signed_up", "signed_in", "activated", "paywall_viewed", "subscribed", "subscription_canceled"]));
  });
});

describe("schemas", () => {
  it("rejects a letter request without a real case id", () => {
    expect(LetterRequest.safeParse({ caseId: "x" }).success).toBe(false);
    expect(LetterRequest.safeParse({ caseId: "6f1c2a7e-1d2b-4c3d-8e9f-0a1b2c3d4e5f" }).data?.kind).toBe("dispute");
  });
  it("checks deadline dates", () => {
    expect(DeadlineInput.safeParse({ title: "Pay", due_date: "2026-13-01x" }).success).toBe(false);
    expect(DeadlineInput.safeParse({ title: "Pay", due_date: "2026-12-24" }).success).toBe(true);
  });
  it("is adults only", () => expect(MINIMUM_AGE).toBe(18));
});
