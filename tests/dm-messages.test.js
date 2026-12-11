import test from "node:test";
import assert from "node:assert/strict";
import { onRequestGet, onRequestPost } from "../functions/api/dm/messages.js";

test("direct messages require the platform database", async () => {
  const request = new Request("https://example.test/api/dm/messages?conversationId=abc");
  const response = await onRequestGet({ request, env: {} });
  assert.equal(response.status, 503);
});

test("direct messages require an authenticated member", async () => {
  const request = new Request("https://example.test/api/dm/messages", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ conversationId: "abc", text: "Hello" })
  });
  const env = { DB: { prepare() { throw new Error("No query should run without a session cookie"); } } };
  const response = await onRequestPost({ request, env });
  assert.equal(response.status, 401);
});
