import test from "node:test";
import assert from "node:assert/strict";
import { onRequest } from "../functions/api/health.js";

test("health endpoint reports provider readiness without exposing API keys", async () => {
  const response = await onRequest({
    request: new Request("https://example.test/api/health", { method: "GET" }),
    env: {
      OPENAI_ENABLED: "false",
      OPENAI_API_KEY: "secret-openai-test",
      GEMINI_ENABLED: "true",
      GEMINI_API_KEY: "secret-gemini-test",
      GROQ_ENABLED: "false",
      ANTHROPIC_ENABLED: "false",
      AI_PROVIDER_ORDER: "gemini,openai,groq,anthropic"
    }
  });

  const raw = await response.text();
  const result = JSON.parse(raw);
  assert.equal(response.status, 200);
  assert.equal(result.status, "ok");
  assert.equal(result.providers.openai.enabled, false);
  assert.equal(result.providers.openai.api_key_configured, true);
  assert.equal(result.providers.gemini.enabled, true);
  assert.equal(result.providers.gemini.api_key_configured, true);
  assert.equal(result.ai_provider_order, "gemini,openai,groq,anthropic");
  assert.equal(raw.includes("secret-openai-test"), false);
  assert.equal(raw.includes("secret-gemini-test"), false);
});

test("health endpoint rejects non-GET requests", async () => {
  const response = await onRequest({
    request: new Request("https://example.test/api/health", { method: "POST" }),
    env: {}
  });
  assert.equal(response.status, 405);
});
