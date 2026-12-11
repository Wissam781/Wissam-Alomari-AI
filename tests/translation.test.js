import test from "node:test";
import assert from "node:assert/strict";
import { onRequestPost } from "../functions/api/translate.js";

test("translation endpoint requires the platform database", async () => {
  const response = await onRequestPost({
    request: new Request("https://example.test/api/translate", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ text: "Hello", targetLanguage: "ar" })
    }),
    env: {}
  });
  assert.equal(response.status, 503);
});

test("translation endpoint requires an authenticated member", async () => {
  const response = await onRequestPost({
    request: new Request("https://example.test/api/translate", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ text: "Hello", targetLanguage: "ar" })
    }),
    env: { DB: { prepare() { throw new Error("No database query should run without a session cookie"); } } }
  });
  assert.equal(response.status, 401);
});
