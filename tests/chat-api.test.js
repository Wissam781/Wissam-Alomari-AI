import test from "node:test";
import assert from "node:assert/strict";
import { onRequestPost, getConfiguredProviders, getProviderStatus } from "../functions/api/chat.js";

const jsonRequest = (messages) => new Request("https://example.test/api/chat", {
  method: "POST",
  headers: { "content-type": "application/json" },
  body: JSON.stringify({ messages })
});

test("AI remains disabled by default and does not call a provider", async () => {
  const originalFetch = globalThis.fetch;
  let calls = 0;
  globalThis.fetch = async () => { calls++; throw new Error("must not call"); };
  try {
    const response = await onRequestPost({
      request: jsonRequest([{ role: "user", content: "مرحبا" }]),
      env: { AI_ENABLED: "false", OPENAI_API_KEY: "secret", OPENAI_MODEL: "model" }
    });
    assert.equal(response.status, 503);
    assert.equal(calls, 0);
  } finally { globalThis.fetch = originalFetch; }
});

test("provider requires both encrypted key and explicit model ID", () => {
  assert.deepEqual(getConfiguredProviders({
    OPENAI_API_KEY: "secret",
    GEMINI_API_KEY: "secret",
    GEMINI_MODEL: "gemini-model"
  }).map(provider => provider.id), ["gemini"]);
  const status = getProviderStatus({ OPENAI_API_KEY: "secret" });
  assert.equal(status.find(provider => provider.id === "openai").configured, false);
});

test("falls back to the next configured provider after quota failure", async () => {
  const originalFetch = globalThis.fetch;
  const calls = [];
  globalThis.fetch = async (url) => {
    calls.push(String(url));
    if (calls.length === 1) return new Response("{}", { status: 429 });
    return new Response(JSON.stringify({
      choices: [{ message: { content: "مرحباً من المزود الاحتياطي" } }]
    }), { status: 200, headers: { "content-type": "application/json" } });
  };
  try {
    const response = await onRequestPost({
      request: jsonRequest([{ role: "user", content: "مرحبا" }]),
      env: {
        AI_ENABLED: "true",
        AI_PROVIDER_ORDER: "openai,groq",
        OPENAI_API_KEY: "first-secret",
        OPENAI_MODEL: "first-model",
        GROQ_API_KEY: "second-secret",
        GROQ_MODEL: "second-model"
      }
    });
    const data = await response.json();
    assert.equal(response.status, 200);
    assert.equal(data.reply, "مرحباً من المزود الاحتياطي");
    assert.equal(data.provider, "groq");
    assert.equal(data.fallback_used, true);
    assert.equal(calls.length, 2);
  } finally { globalThis.fetch = originalFetch; }
});

test("rejects malformed requests before contacting providers", async () => {
  const response = await onRequestPost({
    request: new Request("https://example.test/api/chat", {
      method: "POST", headers: { "content-type": "application/json" }, body: "{"
    }),
    env: { AI_ENABLED: "true", OPENAI_API_KEY: "secret", OPENAI_MODEL: "model" }
  });
  assert.equal(response.status, 400);
});
