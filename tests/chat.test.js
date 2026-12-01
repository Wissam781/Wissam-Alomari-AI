import test from "node:test";
import assert from "node:assert/strict";
import { onRequestPost, getConfiguredProviders, getProviderStatus } from "../functions/api/chat.js";
import { onRequest as health } from "../functions/api/health.js";

const enabledEnv = { AI_ENABLED: "true", OPENAI_API_KEY: "openai-test-key", GEMINI_API_KEY: "gemini-test-key" };
function request(body, headers = {}) {
  return new Request("https://example.test/api/chat", {
    method: "POST", headers: { "content-type": "application/json", ...headers }, body
  });
}

test("AI remains disabled unless the owner enables the master switch", async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async () => { throw new Error("fetch must not run"); };
  try {
    const response = await onRequestPost({ request: request("{not-json"), env: { AI_ENABLED: "false", OPENAI_ENABLED: "false", OPENAI_API_KEY: "key" } });
    assert.equal(response.status, 503);
    assert.match((await response.json()).error, /متوقف/);
  } finally { globalThis.fetch = originalFetch; }
});

test("rejects declared and streamed oversized bodies", async () => {
  const declared = await onRequestPost({ request: request("{}", { "content-length": "24001" }), env: enabledEnv });
  assert.equal(declared.status, 413);
  const stream = new ReadableStream({ start(controller) { controller.enqueue(new TextEncoder().encode("x".repeat(24001))); controller.close(); } });
  const streamedRequest = new Request("https://example.test/api/chat", {
    method: "POST", headers: { "content-type": "application/json" }, body: stream, duplex: "half"
  });
  const streamed = await onRequestPost({ request: streamedRequest, env: enabledEnv });
  assert.equal(streamed.status, 413);
});

test("rejects non-JSON and malformed JSON without an upstream call", async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async () => { throw new Error("fetch must not run"); };
  try {
    const contentType = await onRequestPost({
      request: new Request("https://example.test/api/chat", { method: "POST", headers: { "content-type": "text/plain" }, body: "{}" }),
      env: enabledEnv
    });
    assert.equal(contentType.status, 415);
    const malformed = await onRequestPost({ request: request("{not-json"), env: enabledEnv });
    assert.equal(malformed.status, 400);
  } finally { globalThis.fetch = originalFetch; }
});

test("rejects invalid roles and excessive message counts", async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async () => { throw new Error("fetch must not run"); };
  try {
    const invalid = await onRequestPost({ request: request(JSON.stringify({ messages: [{ role: "system", content: "bad" }] })), env: enabledEnv });
    assert.equal(invalid.status, 400);
    const many = await onRequestPost({
      request: request(JSON.stringify({ messages: Array.from({ length: 13 }, () => ({ role: "user", content: "hello" })) })),
      env: enabledEnv
    });
    assert.equal(many.status, 400);
  } finally { globalThis.fetch = originalFetch; }
});

test("uses the primary provider and normalizes its reply", async () => {
  const originalFetch = globalThis.fetch;
  let captured;
  globalThis.fetch = async (url, options) => {
    captured = { url, options };
    return Response.json({ choices: [{ message: { content: "أهلاً بك" } }] });
  };
  try {
    const response = await onRequestPost({ request: request(JSON.stringify({ messages: [{ role: "user", content: "مرحبا" }] })), env: enabledEnv });
    const result = await response.json();
    assert.equal(response.status, 200);
    assert.equal(result.reply, "أهلاً بك");
    assert.equal(result.provider, "openai");
    assert.equal(captured.url, "https://api.openai.com/v1/chat/completions");
    assert.match(captured.options.headers.Authorization, /^Bearer openai-test-key$/);
    assert.equal(JSON.parse(captured.options.body).messages[0].role, "system");
  } finally { globalThis.fetch = originalFetch; }
});

test("falls back to Gemini when OpenAI quota is exhausted and keeps conversation context", async () => {
  const originalFetch = globalThis.fetch;
  const calls = [];
  globalThis.fetch = async (url, options) => {
    calls.push({ url, body: JSON.parse(options.body) });
    if (url.includes("api.openai.com")) return new Response("quota", { status: 429 });
    return Response.json({ choices: [{ message: { content: "استكملنا" } }] });
  };
  try {
    const response = await onRequestPost({
      request: request(JSON.stringify({ messages: [{ role: "assistant", content: "السياق السابق" }, { role: "user", content: "تابع" }] })),
      env: enabledEnv
    });
    const result = await response.json();
    assert.equal(response.status, 200);
    assert.equal(result.provider, "gemini");
    assert.equal(result.fallback_used, true);
    assert.equal(calls.length, 2);
    assert.equal(calls[1].url, "https://generativelanguage.googleapis.com/v1beta/openai/chat/completions");
    assert.equal(calls[1].body.messages[1].content, "السياق السابق");
    assert.equal(calls[1].body.messages[2].content, "تابع");
  } finally { globalThis.fetch = originalFetch; }
});

test("does not retry another provider for a malformed provider request", async () => {
  const originalFetch = globalThis.fetch;
  let calls = 0;
  globalThis.fetch = async () => { calls++; return new Response("bad request", { status: 400 }); };
  try {
    const response = await onRequestPost({ request: request(JSON.stringify({ messages: [{ role: "user", content: "hello" }] })), env: enabledEnv });
    assert.equal(response.status, 502);
    assert.equal(calls, 1);
  } finally { globalThis.fetch = originalFetch; }
});

test("provider order is configurable and only configured providers are selected", () => {
  const providers = getConfiguredProviders({
    AI_PROVIDER_ORDER: "gemini,openai,unknown,gemini", GEMINI_API_KEY: "g", OPENAI_API_KEY: "o",
    CLOUDFLARE_API_TOKEN: "cf"
  });
  assert.deepEqual(providers.map(provider => provider.id), ["gemini", "openai"]);
});

test("health shows provider readiness without exposing API secrets", async () => {
  const response = await health({
    request: new Request("https://example.test/api/health"),
    env: { AI_ENABLED: "false", OPENAI_API_KEY: "secret-value", GROQ_API_KEY: "groq-secret" }
  });
  const result = await response.json();
  const serialized = JSON.stringify(result);
  assert.equal(result.ai_enabled, false);
  assert.equal(result.configured_provider_count, 2);
  assert.match(serialized, /openai/);
  assert.match(serialized, /groq/);
  assert.doesNotMatch(serialized, /secret-value|groq-secret/);
  assert.equal(getProviderStatus({}).filter(provider => provider.configured).length, 0);
});
