import test from "node:test";
import assert from "node:assert/strict";
import { onRequestPost } from "../functions/api/chat.js";

function request(messages) {
  return new Request("https://example.test/api/chat", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ messages })
  });
}

test("fails over to explicitly enabled Groq after OpenAI rate limiting", async () => {
  const originalFetch = globalThis.fetch;
  const calls = [];
  globalThis.fetch = async (url, options) => {
    calls.push({ url, options });
    if (url === "https://api.openai.com/v1/responses") {
      return Response.json({ error: { code: "rate_limit_exceeded" } }, { status: 429 });
    }
    return Response.json({ choices: [{ message: { content: "رد من المزود البديل" } }] });
  };

  try {
    const response = await onRequestPost({
      request: request([
        { role: "user", content: "ما السؤال السابق؟" },
        { role: "assistant", content: "سأحتفظ بسياق هذه المحادثة." },
        { role: "user", content: "تابع من حيث توقفنا." }
      ]),
      env: {
        OPENAI_ENABLED: "true",
        OPENAI_API_KEY: "test-openai-key",
        OPENAI_MODEL: "test-openai-model",
        GROQ_ENABLED: "true",
        GROQ_API_KEY: "test-groq-key",
        GROQ_MODEL: "test-model",
        AI_PROVIDER_ORDER: "openai,groq"
      }
    });

    const result = await response.json();
    assert.equal(response.status, 200);
    assert.equal(result.provider, "groq");
    assert.equal(result.reply, "رد من المزود البديل");
    assert.equal(calls.length, 2);
    const sent = JSON.parse(calls[1].options.body);
    assert.equal(sent.messages.length, 4);
    assert.equal(sent.messages[1].content, "ما السؤال السابق؟");
    assert.equal(sent.messages[2].content, "سأحتفظ بسياق هذه المحادثة.");
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("does not use a provider unless its own enable flag and key are present", async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async () => {
    throw new Error("no provider should be called");
  };

  try {
    const response = await onRequestPost({
      request: request([{ role: "user", content: "مرحبا" }]),
      env: {
        OPENAI_ENABLED: "false",
        OPENAI_API_KEY: "present-but-disabled",
        GROQ_ENABLED: "true",
        // A missing GROQ_API_KEY must keep Groq unavailable.
        GEMINI_ENABLED: "false",
        ANTHROPIC_ENABLED: "false"
      }
    });
    assert.equal(response.status, 503);
  } finally {
    globalThis.fetch = originalFetch;
  }
});
