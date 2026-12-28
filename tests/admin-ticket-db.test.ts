import { test } from "vitest";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";

const sql = readFileSync(new URL("../supabase/migrations/20261228210000_admin_ops_corrections.sql", import.meta.url), "utf8");
const fn = sql.slice(sql.indexOf("create or replace function public.admin_open_case_ticket"), sql.indexOf("create or replace function public.admin_ai_costs"));

test("admin_open_case_ticket inserts against identity numbers and length checks", () => {
  const setup = `
    create schema if not exists auth;
    create schema if not exists private;
    create table auth.users (id uuid primary key, email text);
    create table public.profiles (id uuid primary key, full_name text);
    create table public.cases (id uuid primary key, user_id uuid);
    create table public.support_tickets (
      id uuid primary key default gen_random_uuid(),
      number bigint generated always as identity,
      user_id uuid,
      email text not null,
      name text,
      subject text not null check (char_length(subject) <= 160),
      topic text not null default 'other',
      platform text not null default 'web',
      status text not null default 'open',
      case_id uuid,
      user_unread boolean not null default false,
      last_message_at timestamptz not null default now()
    );
    create table public.support_messages (
      id uuid primary key default gen_random_uuid(),
      ticket_id uuid not null,
      from_staff boolean not null default false,
      author_id uuid,
      body text not null check (char_length(body) <= 5000)
    );
    create or replace function auth.uid() returns uuid language sql as $$ select '11111111-1111-4111-8111-111111111111'::uuid $$;
    create or replace function private.admin_require_role(text[]) returns void language plpgsql as $$ begin null; end $$;
    create or replace function public.admin_log(text, text, text, jsonb, jsonb, text, text) returns void language plpgsql as $$ begin null; end $$;
    insert into auth.users values ('11111111-1111-4111-8111-111111111111', 'maria@example.com');
    insert into public.profiles values ('11111111-1111-4111-8111-111111111111', 'Maria Lopez');
    insert into public.cases values ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', '11111111-1111-4111-8111-111111111111');
  `;
  try {
    execFileSync("psql", ["-d", "postgres", "-c", "select 1"], { stdio: "pipe" });
  } catch {
    return;
  }
  execFileSync("psql", ["-d", "postgres", "-v", "ON_ERROR_STOP=1", "-c", "drop database if exists tib_admin_test"], { stdio: "pipe" });
  execFileSync("psql", ["-d", "postgres", "-v", "ON_ERROR_STOP=1", "-c", "create database tib_admin_test"], { stdio: "pipe" });
  execFileSync("psql", ["-d", "tib_admin_test", "-v", "ON_ERROR_STOP=1", "-c", setup], { stdio: "pipe" });
  execFileSync("psql", ["-d", "tib_admin_test", "-v", "ON_ERROR_STOP=1", "-c", fn], { stdio: "pipe" });
  const out = execFileSync("psql", ["-d", "tib_admin_test", "-v", "ON_ERROR_STOP=1", "-t", "-A", "-c", "select public.admin_open_case_ticket('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', repeat('S', 200), repeat('B', 6000));"], { encoding: "utf8" });
  const row = JSON.parse(out.trim());
  assert.equal(typeof row.message_id, "string");
  assert.equal(row.subject.length, 160);
  const lens = execFileSync("psql", ["-d", "tib_admin_test", "-t", "-A", "-c", "select char_length(subject) || ',' || (select char_length(body) from support_messages limit 1) || ',' || number from support_tickets;"], { encoding: "utf8" }).trim();
  assert.equal(lens, "160,5000,1");
});
