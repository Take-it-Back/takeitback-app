// node --test tests/*.test.ts
import { test } from "node:test";
import assert from "node:assert/strict";
import { envProblems } from "../lib/env.ts";

const base = { NEXT_PUBLIC_SUPABASE_URL: "https://x.supabase.co", NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "sb_publishable_abc" };
test("the minimum settings pass", () => assert.deepEqual(envProblems(base as NodeJS.ProcessEnv), []));
test("a missing Supabase key is reported", () => assert.deepEqual(envProblems({ NEXT_PUBLIC_SUPABASE_URL: "https://x.supabase.co" } as NodeJS.ProcessEnv), ["NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY"]));
test("a wrong-looking secret key is reported by name only", () => assert.deepEqual(envProblems({ ...base, SUPABASE_SECRET_KEY: "eyJhbGciOi" } as NodeJS.ProcessEnv), ["SUPABASE_SECRET_KEY"]));
