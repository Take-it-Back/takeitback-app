import { test } from "vitest";
import assert from "node:assert/strict";
import nextConfig from "../next.config.ts";

const ADMIN = "admin.takeitback.app";
const FORM_ACTION = ["'self'", "https://www.takeitback.app", "https://checkout.stripe.com", "https://billing.stripe.com"];

test("form-action allows only this site, www and Stripe, on both the normal and the admin CSP", async () => {
  const rules = (await nextConfig.headers?.()) ?? [];
  const withCsp = rules.filter((r) => r.headers.some((h) => h.key === "Content-Security-Policy"));
  const normal = withCsp.filter((r) => r.missing?.some((m) => m.type === "host" && m.value === ADMIN));
  const admin = withCsp.filter((r) => r.has?.some((m) => m.type === "host" && m.value === ADMIN));
  assert.equal(withCsp.length, 2);
  assert.equal(normal.length, 1);
  assert.equal(admin.length, 1);

  for (const [name, rule] of [["normal", normal[0]], ["admin", admin[0]]] as const) {
    const csp = rule.headers.find((h) => h.key === "Content-Security-Policy")?.value ?? "";
    const formAction = csp.split(";").map((d) => d.trim().split(/\s+/)).filter(([key]) => key === "form-action");
    assert.equal(formAction.length, 1, name);
    assert.deepEqual(formAction[0].slice(1).sort(), [...FORM_ACTION].sort(), name);
  }
});
