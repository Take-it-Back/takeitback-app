import { test } from "vitest";
import assert from "node:assert/strict";
import { NextRequest } from "next/server";
import { marketingRedirect } from "../lib/adminHost.ts";
import { middleware } from "../middleware.ts";

const APP = "app.takeitback.app";
const WWW = "https://www.takeitback.app";

test("marketing and unknown paths on the app host go to the same path on www", () => {
  for (const p of ["/", "/guides", "/guides/how-to-get-an-itemized-medical-bill", "/laws/medical-debt/louisiana", "/states/ohio", "/legal-aid", "/es/guias", "/features/letters", "/status", "/no-such-page"]) {
    assert.equal(marketingRedirect(APP, "GET", p), WWW + p, p);
    assert.equal(marketingRedirect(APP, "HEAD", p), WWW + p, p);
  }
});
test("paths that only look like app paths still redirect", () => {
  for (const p of ["/apple", "/login-help", "/authors", "/apis", "/supporters", "/renters"]) assert.equal(marketingRedirect(APP, "GET", p), WWW + p, p);
});
test("app paths, support and static files stay on the app host", () => {
  for (const p of [
    "/app", "/app/cases", "/login", "/login/x", "/auth", "/auth/callback", "/api", "/api/health",
    "/support", "/support/", "/support/t/abc", "/r", "/r/CODE", "/_next/static/chunks/a.js", "/_next/image",
    "/4ea480fd2269f297/script.js", "/4ea480fd2269f297/vitals", "/monitoring",
    "/.well-known/apple-app-site-association", "/.well-known/assetlinks.json",
    "/sw.js", "/manifest.webmanifest", "/robots.txt", "/sitemap.xml", "/og.png", "/llms.txt", "/offline.html", "/icons/icon-192.png",
  ]) assert.equal(marketingRedirect(APP, "GET", p), null, p);
});
test("app paths stay on the app host in any letter case", () => {
  for (const p of [
    "/LOGIN", "/Login/x", "/APP", "/APP/cases", "/Auth/Callback", "/API/health", "/Support", "/Support/t/abc", "/R/CODE",
    "/_NEXT/image", "/4EA480FD2269F297/vitals", "/Monitoring", "/.Well-Known/assetlinks",
  ]) assert.equal(marketingRedirect(APP, "GET", p), null, p);
});
test("mixed case marketing paths redirect with their path and query unchanged", () => {
  for (const p of ["/APPLE", "/Supporters", "/LOGIN-help", "/Guides/Some-Guide"]) {
    assert.equal(marketingRedirect(APP, "GET", p, "?Ref=AbC"), `${WWW}${p}?Ref=AbC`, p);
  }
});
test("only the app host redirects, whatever its case or port", () => {
  for (const h of ["www.takeitback.app", "takeitback.app", "admin.takeitback.app", "localhost:3000", "app-git-main.vercel.app", "app.takeitback.app.evil.com", "", null, undefined]) {
    assert.equal(marketingRedirect(h, "GET", "/guides"), null, String(h));
  }
  for (const h of ["App.TakeItBack.app", "app.takeitback.app:443"]) assert.equal(marketingRedirect(h, "GET", "/guides"), `${WWW}/guides`, h);
});
test("POST and other methods are left alone", () => {
  for (const m of ["POST", "PUT", "PATCH", "DELETE", "OPTIONS"]) assert.equal(marketingRedirect(APP, m, "/guides"), null, m);
});
test("the query string is kept and the redirect never leaves www", () => {
  assert.equal(marketingRedirect(APP, "GET", "/legal-aid", "?zip=10001"), `${WWW}/legal-aid?zip=10001`);
  assert.equal(new URL(marketingRedirect(APP, "GET", "//evil") ?? "").host, "www.takeitback.app");
});

const run = (url: string, method = "GET") => middleware(new NextRequest(url, { method, headers: { host: new URL(url).host } }));

test("middleware sends a 308 before the zip lookup", async () => {
  const res = await run(`https://${APP}/legal-aid?zip=10001`);
  assert.equal(res.status, 308);
  assert.equal(res.headers.get("location"), `${WWW}/legal-aid?zip=10001`);
});
test("middleware serves /support on the app host and still rewrites it on www", async () => {
  const app = await run(`https://${APP}/support`);
  assert.equal(app.headers.get("location"), null);
  assert.equal(app.headers.get("x-middleware-next"), "1");
  const www = await run(`${WWW}/support`);
  assert.equal(www.headers.get("x-middleware-rewrite"), `https://${APP}/support`);
});
test("middleware does not redirect mixed case app paths to www", async () => {
  for (const p of ["/LOGIN", "/APP", "/Support"]) {
    const res = await run(`https://${APP}${p}`);
    assert.equal(res.headers.get("location"), null, p);
    assert.equal(res.headers.get("x-middleware-next"), "1", p);
  }
});
test("middleware leaves marketing pages on www and form posts on the app host alone", async () => {
  for (const res of [await run(`${WWW}/guides`), await run(`https://${APP}/guides`, "POST")]) {
    assert.equal(res.headers.get("location"), null);
    assert.equal(res.headers.get("x-middleware-next"), "1");
  }
});
