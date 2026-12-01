import { describe, expect, it, vi } from "vitest";
import { createApi, queryKeys } from "../src";

function fakeClient(rows: unknown[]) {
  const calls: string[] = [];
  const builder: Record<string, unknown> = {};
  for (const m of ["select", "eq", "order", "limit", "update"]) builder[m] = vi.fn((...a: unknown[]) => { calls.push(`${m}:${JSON.stringify(a[0])}`); return builder; });
  builder.maybeSingle = vi.fn(async () => ({ data: rows[0] ?? null, error: null }));
  builder.then = (res: (v: unknown) => void) => res({ data: rows, error: null });
  return { client: { from: vi.fn((t: string) => { calls.push(`from:${t}`); return builder; }) }, calls };
}

describe("createApi", () => {
  it("lists cases newest first", async () => {
    const { client, calls } = fakeClient([{ id: "1" }]);
    const api = createApi(client as never);
    expect(await api.cases()).toEqual([{ id: "1" }]);
    expect(calls).toContain("from:cases");
    expect(calls.some((c) => c.startsWith("order:\"updated_at\""))).toBe(true);
  });
  it("filters deadlines by case when given", async () => {
    const { client, calls } = fakeClient([]);
    await createApi(client as never).deadlines("abc");
    expect(calls).toContain('eq:"case_id"');
  });
});

describe("queryKeys", () => {
  it("are stable and shared", () => {
    expect(queryKeys.cases()).toEqual(["cases"]);
    expect(queryKeys.deadlines()).toEqual(["deadlines", "all"]);
    expect(queryKeys.case("x")).toEqual(["case", "x"]);
  });
});
