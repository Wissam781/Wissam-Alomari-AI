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
  assert.doesNotMatch(wrangler, /^\\[ai\\]$/m);
  assert.match(wrangler, /binding is intentionally omitted until the owner approves/i);
});

test("browser chat does not contain provider or Turnstile secrets", () => {
  assert.doesNotMatch(chat, /OPENAI_API_KEY|TURNSTILE_SECRET_KEY/);
  assert.doesNotMatch(chat, /env\\.AI\\.run|AI\\.run\\(/);
  assert.match(chat, /fetch\\("\\/api\\/chat"/);
});

test("deployment guide requires server-side Turnstile validation and account-level controls", () => {
  assert.match(setup, /Siteverify/);
  assert.match(setup, /WAF\\/Rate Limiting/);
  assert.match(setup, /ليس مصادقة/);
});
