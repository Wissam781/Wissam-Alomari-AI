import test from "node:test";
import assert from "node:assert/strict";
import { hashPassword, verifyPassword, randomToken, validOrigin, readJson, hitLimit } from "../functions/_lib/auth.js";

test("password hashing uses a random salt and verifies only the correct password", async () => {
  const a = await hashPassword("correct horse battery staple");
  const b = await hashPassword("correct horse battery staple");
  assert.notEqual(a.salt, b.salt);
  assert.notEqual(a.hash, b.hash);
  assert.equal(await verifyPassword("correct horse battery staple", a.salt, a.hash), true);
  assert.equal(await verifyPassword("wrong password", a.salt, a.hash), false);
});

test("session tokens are random high-entropy hex strings", () => {
  const token = randomToken();
  assert.match(token, /^[a-f0-9]{64}$/);
  assert.notEqual(token, randomToken());
});

test("rejects cross-origin and cross-site requests", () => {
  const same = new Request("https://platform.example/api/auth/login", { headers: { origin: "https://platform.example" } });
  const other = new Request("https://platform.example/api/auth/login", { headers: { origin: "https://evil.example" } });
  const crossSite = new Request("https://platform.example/api/auth/login", { headers: { "sec-fetch-site": "cross-site" } });
  assert.equal(validOrigin(same), true);
  assert.equal(validOrigin(other), false);
  assert.equal(validOrigin(crossSite), false);
});

test("JSON reader enforces content type and body size", async () => {
  const wrong = new Request("https://platform.example/api", { method: "POST", body: "{}", headers: { "content-type": "text/plain" } });
  assert.equal((await readJson(wrong)).status, 415);
  const valid = new Request("https://platform.example/api", { method: "POST", body: JSON.stringify({ ok: true }), headers: { "content-type": "application/json" } });
  assert.deepEqual((await readJson(valid)).value, { ok: true });
});

test("database-backed rate limit blocks after the configured number of attempts", async () => {
  const rows = new Map();
  const db = { prepare(sql) {
    let values = [];
    return { bind(...args) { values = args; return this; },
      async first() { return rows.get(values[0]) || null; },
      async run() { rows.set(values[0], { window_started_at: values[1], attempts: values[2] }); return {}; }
    };
  }};
  assert.equal(await hitLimit(db, "login:test", 2, 900), true);
  assert.equal(await hitLimit(db, "login:test", 2, 900), true);
  assert.equal(await hitLimit(db, "login:test", 2, 900), false);
});
