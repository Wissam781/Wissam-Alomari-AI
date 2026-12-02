import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const wrangler = await readFile(new URL("../wrangler.toml", import.meta.url), "utf8");
const chat = await readFile(new URL("../chat.html", import.meta.url), "utf8");
const setup = await readFile(new URL("../docs/AI_CHAT_SETUP.md", import.meta.url), "utf8");

test("Wrangler keeps the chat disabled by default", () => {
  assert.match(wrangler, /^CHAT_ENABLED = "false"$/m);
});

test("Workers AI binding remains absent until owner approval", () => {
  assert.ok(!wrangler.includes("[ai]"));
  assert.match(wrangler, /binding is intentionally omitted until the owner approves/i);
});

test("browser chat does not contain provider or Turnstile secrets", () => {
  assert.ok(!chat.includes("OPENAI_API_KEY"));
  assert.ok(!chat.includes("TURNSTILE_SECRET_KEY"));
  assert.ok(!chat.includes("env.AI.run"));
  assert.ok(chat.includes('fetch("/api/chat"'));
});

test("deployment guide requires server-side Turnstile validation and account-level controls", () => {
  assert.ok(setup.includes("Siteverify"));
  assert.ok(setup.includes("WAF/Rate Limiting"));
  assert.ok(setup.includes("ليس مصادقة"));
  assert.ok(setup.includes("Wrangler configuration file or the Cloudflare dashboard"));
  assert.ok(setup.includes("usage charges even in local development"));
});
