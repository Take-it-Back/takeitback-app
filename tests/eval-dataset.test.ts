import { test } from "vitest";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

type EvalCase = {
  id: string;
  context: string;
  document: string;
  expect: {
    category: string;
    red_flag: boolean;
    findings_any: string[][];
    deadlines: { owner: string; date: string }[];
    must_not: string[];
  };
};

test("evals/cases.json covers 30+ synthetic cases across all four fights with red flags", () => {
  const cases = JSON.parse(readFileSync(new URL("../evals/cases.json", import.meta.url), "utf8")) as EvalCase[];
  assert.ok(cases.length >= 30, `expected at least 30 eval cases, got ${cases.length}`);

  const counts: Record<string, number> = {};
  let redFlags = 0;
  const ids = new Set<string>();

  for (const c of cases) {
    assert.ok(c.id && !ids.has(c.id), `duplicate or missing id: ${c.id}`);
    ids.add(c.id);
    assert.ok(c.document.trim().length > 40, `document too short for ${c.id}`);
    assert.ok(Array.isArray(c.expect.findings_any), `missing findings_any for ${c.id}`);
    assert.ok(Array.isArray(c.expect.deadlines), `missing deadlines for ${c.id}`);
    assert.ok(Array.isArray(c.expect.must_not), `missing must_not for ${c.id}`);
    counts[c.expect.category] = (counts[c.expect.category] || 0) + 1;
    if (c.expect.red_flag) redFlags++;
  }

  for (const fight of ["medical", "insurance", "landlord", "debt"]) {
    assert.ok((counts[fight] || 0) >= 6, `expected >= 6 cases for ${fight}, got ${counts[fight] || 0}`);
  }
  assert.ok(redFlags >= 4, `expected >= 4 red-flag cases, got ${redFlags}`);
});
