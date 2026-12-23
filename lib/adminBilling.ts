import type { AdminRole } from "./adminRole";

export const USERS_VIEW_ROLES: AdminRole[] = ["owner", "admin", "support", "readonly"];
export const BILLING_WRITE_ROLES: AdminRole[] = ["owner", "admin"];
export const RETENTION_VIEW_ROLES: AdminRole[] = ["owner", "admin", "marketing", "readonly"];
export const COMPLIANCE_VIEW_ROLES: AdminRole[] = ["owner", "admin", "support", "readonly"];

export type BillingActionKind = "extend" | "cancel" | "refund";

export function canRunBillingAction(role: AdminRole): boolean {
  return BILLING_WRITE_ROLES.includes(role);
}

export function validateBillingAction(input: {
  userId: string;
  action: string;
  days?: number | null;
  reason: string;
}): { ok: true; userId: string; action: BillingActionKind; days: number | null; reason: string } | { ok: false; error: string } {
  const userId = input.userId.trim();
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(userId)) {
    return { ok: false, error: "Invalid user ID." };
  }
  const action = input.action.trim();
  if (action !== "extend" && action !== "cancel" && action !== "refund") {
    return { ok: false, error: "Invalid billing action." };
  }
  const reason = input.reason.trim();
  if (reason.length < 3 || reason.length > 300) {
    return { ok: false, error: "Please enter a brief reason (3 to 300 characters) for the audit log." };
  }
  if (action === "extend") {
    const days = Number(input.days);
    if (!Number.isInteger(days) || days < 1 || days > 365) {
      return { ok: false, error: "Extension must be between 1 and 365 days." };
    }
    return { ok: true, userId, action, days, reason };
  }
  return { ok: true, userId, action, days: null, reason };
}
