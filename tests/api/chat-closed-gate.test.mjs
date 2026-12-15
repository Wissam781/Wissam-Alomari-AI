import test from "node:test";
import assert from "node:assert/strict";
import { onRequestPost } from "../../functions/api/chat.js";

test("closed chat gate rejects before parsing or contacting any provider", async () => {
  let aiCalls = 0;
  const request = new Request("https://wissam.example/api/chat", {
    method: "POST",
    headers: { "Content-Type": "text/plain" },
    body: "{ this is deliberately not JSON"
  });
  const response = await onRequestPost({
    request,
    env: {
      CHAT_ENABLED: "false",
      AI: {
        run: async () => {
          aiCalls += 1;
          throw new Error("must never be called");
        }
      },
      TURNSTILE_SITE_KEY: "public-test-key",
      TURNSTILE_SECRET_KEY: "mock-only-secret"
    }
  });

  assert.equal(response.status, 503);
  assert.equal(aiCalls, 0);
  assert.equal(response.headers.get("Cache-Control"), "no-store");
  assert.equal(response.headers.get("X-Content-Type-Options"), "nosniff");
  assert.match((await response.json()).error, /مغلقة حالياً/);
});
