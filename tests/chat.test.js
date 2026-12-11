import test from "node:test";
import assert from "node:assert/strict";
import { onRequestPost } from "../functions/api/chat.js";

const enabledEnv = {
  AI_ENABLED: "true",
  OPENAI_ENABLED: "true",
  OPENAI_API_KEY: "test-key-that-is-never-sent",
  OPENAI_MODEL: "test-model"
};

function request(body, headers = {}) {
  return new Request("https://example.test/api/chat", {
    method: "POST",
    headers: { "content-type": "application/json", ...headers },
    body
  });
}

test("paid AI stays disabled unless the owner explicitly enables it", async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async () => {
    throw new Error("fetch must not run while AI is disabled");
  };

  try {
    const response = await onRequestPost({
      request: request("{not-json"),
      env: { OPENAI_ENABLED: "false", OPENAI_API_KEY: "test-key" }
    });
    assert.equal(response.status, 503);
    assert.match((await response.json()).error, /متوقف/);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("rejects a declared body larger than 24,000 bytes before reading it", async () => {
  const response = await onRequestPost({
    request: request("{}", { "content-length": "24001" }),
    env: enabledEnv
  });
  assert.equal(response.status, 413);
});

test("rejects a streamed body larger than 24,000 bytes without content-length", async () => {
  const oversized = new ReadableStream({
    start(controller) {
      controller.enqueue(new TextEncoder().encode("x".repeat(24001)));
      controller.close();
    }
  });
  const streamedRequest = new Request("https://example.test/api/chat", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: oversized,
    duplex: "half"
  });

  const response = await onRequestPost({ request: streamedRequest, env: enabledEnv });
  assert.equal(response.status, 413);
});

test("requires JSON content type", async () => {
  const response = await onRequestPost({
    request: new Request("https://example.test/api/chat", {
      method: "POST",
      headers: { "content-type": "text/plain" },
      body: "{}"
    }),
    env: enabledEnv
  });
  assert.equal(response.status, 415);
});

test("rejects malformed JSON without calling the upstream API", async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async () => {
    throw new Error("fetch must not run for malformed JSON");
  };

  try {
    const response = await onRequestPost({
      request: request("{not-json"),
      env: enabledEnv
    });
    assert.equal(response.status, 400);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("rejects invalid message roles and message counts without an API call", async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async () => {
    throw new Error("fetch must not run for invalid messages");
  };

  try {
    const invalidRole = await onRequestPost({
      request: request(JSON.stringify({ messages: [{ role: "system", content: "bad" }] })),
      env: enabledEnv
    });
    assert.equal(invalidRole.status, 400);

    const tooMany = await onRequestPost({
      request: request(JSON.stringify({
        messages: Array.from({ length: 13 }, () => ({ role: "user", content: "hello" }))
      })),
      env: enabledEnv
    });
    assert.equal(tooMany.status, 400);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("returns a mocked AI reply and sends no real network request", async () => {
  const originalFetch = globalThis.fetch;
  let capturedRequest;
  globalThis.fetch = async (url, options) => {
    capturedRequest = { url, options };
    return Response.json({ choices: [{ message: { content: "اختبار ناجح" } }] });
  };

  try {
    const response = await onRequestPost({
      request: request(JSON.stringify({
        messages: [
          { role: "user", content: "مرحبا" }
        ]
      })),
      env: enabledEnv
    });

    assert.equal(response.status, 200);
    assert.equal((await response.json()).reply, "اختبار ناجح");
    assert.equal(capturedRequest.url, "https://api.openai.com/v1/chat/completions");
    assert.equal(JSON.parse(capturedRequest.options.body).model, "test-model");
    assert.match(capturedRequest.options.headers.Authorization, /^Bearer test-key/);
  } finally {
    globalThis.fetch = originalFetch;
  }
});


test("passes the selected English language to the assistant system prompt", async () => {
  const originalFetch = globalThis.fetch;
  let capturedMessages;
  globalThis.fetch = async (_url, options) => {
    capturedMessages = JSON.parse(options.body).messages;
    return Response.json({ choices: [{ message: { content: "Hello!" } }] });
  };

  try {
    const response = await onRequestPost({
      request: request(JSON.stringify({
        language: "en",
        messages: [{ role: "user", content: "Hello" }]
      })),
      env: enabledEnv
    });
    assert.equal(response.status, 200);
    assert.match(capturedMessages[0].content, /Reply in English only/);
  } finally {
    globalThis.fetch = originalFetch;
  }
});
