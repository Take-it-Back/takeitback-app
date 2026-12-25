import { describe, expect, it } from "vitest";
import {
  CLOSED_CASE_RETENTION_MONTHS,
  RETENTION_WARNING_DAYS,
  formatRetentionDate,
  isDueForRetentionDeletion,
  isDueForRetentionWarning,
  retentionDeleteDate,
} from "../lib/retention";
import { retentionWarningEmail } from "../lib/emails/templates";

describe("data retention policy", () => {
  it("uses 24-month retention and 30-day advance warning", () => {
    expect(CLOSED_CASE_RETENTION_MONTHS).toBe(24);
    expect(RETENTION_WARNING_DAYS).toBe(30);
  });

  it("computes the 24-month deletion date in UTC", () => {
    const d = retentionDeleteDate("2025-01-15T12:00:00Z");
    expect(d.toISOString()).toBe("2027-01-15T12:00:00.000Z");
    expect(formatRetentionDate(d)).toBe("January 15, 2027");
  });

  it("flags cases within 30 days of deletion when not yet warned", () => {
    const closedAt = "2025-01-15T12:00:00Z";
    expect(isDueForRetentionWarning(closedAt, null, new Date("2026-12-10T12:00:00Z"))).toBe(false);
    expect(isDueForRetentionWarning(closedAt, null, new Date("2026-12-20T12:00:00Z"))).toBe(true);
    expect(isDueForRetentionWarning(closedAt, "2026-12-17T03:00:00Z", new Date("2026-12-20T12:00:00Z"))).toBe(false);
    expect(isDueForRetentionWarning(closedAt, null, new Date("2027-01-15T12:00:00Z"))).toBe(false);
  });

  it("flags cases at or past the 24-month cutoff for deletion", () => {
    const closedAt = "2025-01-15T12:00:00Z";
    expect(isDueForRetentionDeletion(closedAt, new Date("2027-01-14T23:59:59Z"))).toBe(false);
    expect(isDueForRetentionDeletion(closedAt, new Date("2027-01-15T12:00:00Z"))).toBe(true);
    expect(isDueForRetentionDeletion(null, new Date("2027-01-15T12:00:00Z"))).toBe(false);
  });

  it("builds a clean HTML retention warning email with zero em dashes", () => {
    const email = retentionWarningEmail("Austin Shission", "Hospital ER Bill", "January 15, 2027", "case-123");
    expect(email.subject).toContain("Hospital ER Bill");
    expect(email.subject).toContain("January 15, 2027");
    expect(email.html).toContain("/app/cases/case-123");
    expect(email.html).not.toMatch(/[—–]/);
    expect(email.text).not.toMatch(/[—–]/);
  });
});
