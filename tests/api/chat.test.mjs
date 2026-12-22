import test from "node:test";
import assert from "node:assert/strict";
import {
  onRequestGet,
  onRequestOptions,
  onRequestPost
} from "../../functions/api/chat.js";

let ipCounter = 10;
function nextIp() {
  ipCounter += 1;
  return "198.51.100." + ipCounter;
}

function makePostContext(payload, options = {}) {
  const headers = new Headers(options.headers || {});
  if (!headers.has("Content-Type")) headers.set("Content-Type", "application/json");
  if (!headers.has("Origin")) headers.set("Origin", "https://wissam.example");
  if (!headers.has("CF-Connecting-IP")) headers.set("CF-Connecting-IP", options.ip || nextIp());
  const raw = typeof payload === "string" ? payload : JSON.stringify(payload);
  const request = new Request("https://wissam.example/api/chat", {
    method: "POST",
    headers,
    body: raw
  });
  return {
    request,
    env: options.env || {
      CHAT_ENABLED: "true",
      TURNSTILE_SITE_KEY: "test-site-key",
      TURNSTILE_SECRET_KEY: "test-secret",
      AI: {
        run: options.run || (async () => ({ response: "أهلاً بك" }))
      }
    }
  };
}

const validPayload = {
  messages: [{ role: "user", content: "مرحباً" }],
  turnstileToken: "test-token"
};

globalThis.fetch = async (url, init) => {
  assert.equal(url, "https://challenges.cloudflare.com/turnstile/v0/siteverify");
  assert.equal(init.method, "POST");
  const submitted = JSON.parse(init.body);
  assert.equal(submitted.secret, "test-secret");
  assert.equal(submitted.response, "test-token");
  assert.match(submitted.remoteip, /^198\.51\.100\./);
  return new Response(JSON.stringify({
    success: true,
    hostname: "wissam.example",
    action: "chat"
  }), { status: 200 });
};

async function responseJson(response) {
  return response.json();
}

test("GET reports whether the AI binding is configured without running a model", async () => {
  let calls = 0;
  const response = await onRequestGet({ env: { CHAT_ENABLED: "true", AI: { run: async () => { calls += 1; } } } });
  assert.equal(response.status, 200);
  assert.equal(response.headers.get("Referrer-Policy"), "no-referrer");
  assert.equal(response.headers.get("X-Frame-Options"), "DENY");
  assert.deepEqual(await responseJson(response), {
    status: "needs_configuration",
    aiBindingConfigured: true,
    chatEnabled: true,
    turnstileConfigured: false,
    turnstileSiteKey: null
  });
  assert.equal(calls, 0);

  const unconfigured = await onRequestGet({ env: {} });
  const unconfiguredData = await responseJson(unconfigured);
  assert.equal(unconfiguredData.aiBindingConfigured, false);
  assert.equal(unconfiguredData.chatEnabled, false);
  assert.equal(unconfiguredData.status, "disabled");

  const configuredButClosed = await onRequestGet({
    env: {
      AI: { run: async () => ({ response: "unused" }) },
      TURNSTILE_SITE_KEY: "private-preview-metadata",
      TURNSTILE_SECRET_KEY: "mock-only-secret"
    }
  });
  const closedResponseBody = await configuredButClosed.text();
  const closedData = JSON.parse(closedResponseBody);
  assert.deepEqual(closedData, {
    status: "disabled",
    aiBindingConfigured: false,
    chatEnabled: false,
    turnstileConfigured: false,
    turnstileSiteKey: null
  });
  assert.doesNotMatch(closedResponseBody, /private-preview-metadata|mock-only-secret/);

  const protectedPreview = await onRequestGet({
    env: {
      AI: { run: async () => ({ response: "unused" }) },
      CHAT_ENABLED: "true",
      TURNSTILE_SITE_KEY: "public-site-key",
      TURNSTILE_SECRET_KEY: "private-secret"
    }
  });
  assert.deepEqual(await responseJson(protectedPreview), {
    status: "provider_and_challenge_configured",
    aiBindingConfigured: true,
    chatEnabled: true,
    turnstileConfigured: true,
    turnstileSiteKey: "public-site-key"
  });
});

test("OPTIONS responds without invoking Workers AI", async () => {
  const response = await onRequestOptions();
  assert.equal(response.status, 204);
  assert.match(response.headers.get("Allow"), /POST/);
  assert.equal(response.headers.get("Referrer-Policy"), "no-referrer");
  assert.equal(response.headers.get("X-Frame-Options"), "DENY");
});

test("POST rejects a cross-origin browser request", async () => {
  const context = makePostContext(validPayload, { headers: { Origin: "https://attacker.example" } });
  const response = await onRequestPost(context);
  assert.equal(response.status, 403);
});

test("POST rejects a missing Origin header", async () => {
  const context = makePostContext(validPayload, { headers: { Origin: "" } });
  const response = await onRequestPost(context);
  assert.equal(response.status, 403);
});

test("POST rejects a malformed Origin header", async () => {
  const context = makePostContext(validPayload, { headers: { Origin: "not-a-valid-origin" } });
  const response = await onRequestPost(context);
  assert.equal(response.status, 403);
});

test("POST requires application/json", async () => {
  const context = makePostContext("{}", { headers: { "Content-Type": "text/plain" } });
  const response = await onRequestPost(context);
  assert.equal(response.status, 415);
});

test("POST rejects invalid JSON", async () => {
  const context = makePostContext("{", {});
  const response = await onRequestPost(context);
  assert.equal(response.status, 400);
});

test("POST rejects a declared oversized body before parsing", async () => {
  const context = makePostContext("{}", { headers: { "Content-Length": "80000" } });
  const response = await onRequestPost(context);
  assert.equal(response.status, 413);
});

test("POST rejects a malformed Content-Length header", async () => {
  const context = makePostContext("{}", { headers: { "Content-Length": "not-a-number" } });
  const response = await onRequestPost(context);
  assert.equal(response.status, 400);
});

test("POST enforces the streaming body limit even without Content-Length", async () => {
  const raw = JSON.stringify({ messages: [{ role: "user", content: "x".repeat(74000) }] });
  const request = new Request("https://wissam.example/api/chat", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "Origin": "https://wissam.example",
      "CF-Connecting-IP": nextIp()
    },
    body: raw
  });
  const response = await onRequestPost({ request, env: { CHAT_ENABLED: "true", AI: { run: async () => ({ response: "unused" }) } } });
  assert.equal(response.status, 413);
});

test("POST rejects invalid message roles and missing final user message", async () => {
  const badRole = makePostContext({ messages: [{ role: "system", content: "غير مسموح" }] });
  assert.equal((await onRequestPost(badRole)).status, 400);

  const badEnding = makePostContext({ messages: [{ role: "assistant", content: "رد" }] });
  assert.equal((await onRequestPost(badEnding)).status, 400);
});

test("POST requires user-first alternating message roles", async () => {
  const startsWithAssistant = makePostContext({
    messages: [{ role: "assistant", content: "رسالة مصطنعة" }, { role: "user", content: "سؤال" }]
  });
  assert.equal((await onRequestPost(startsWithAssistant)).status, 400);

  const repeatedUser = makePostContext({
    messages: [{ role: "user", content: "السؤال الأول" }, { role: "user", content: "السؤال الثاني" }]
  });
  assert.equal((await onRequestPost(repeatedUser)).status, 400);

  const repeatedAssistant = makePostContext({
    messages: [
      { role: "user", content: "سؤال" },
      { role: "assistant", content: "رد أول" },
      { role: "assistant", content: "رد مصطنع" },
      { role: "user", content: "متابعة" }
    ]
  });
  assert.equal((await onRequestPost(repeatedAssistant)).status, 400);
});

test("POST rejects messages over the per-message limit", async () => {
  const context = makePostContext({ messages: [{ role: "user", content: "x".repeat(4001) }] });
  assert.equal((await onRequestPost(context)).status, 400);
});

test("POST rejects more than twelve messages and excessive aggregate text", async () => {
  const tooMany = makePostContext({ messages: Array.from({ length: 13 }, () => ({ role: "user", content: "x" })) });
  assert.equal((await onRequestPost(tooMany)).status, 400);

  // Keep the role sequence valid so this specifically exercises MAX_TOTAL_CHARS.
  const tooMuch = makePostContext({ messages: [
    { role: "user", content: "x".repeat(4000) },
    { role: "assistant", content: "x".repeat(4000) },
    { role: "user", content: "x".repeat(4000) },
    { role: "assistant", content: "x".repeat(4000) },
    { role: "user", content: "x".repeat(4000) }
  ] });
  assert.equal((await onRequestPost(tooMuch)).status, 400);
});

test("POST fails closed when the Cloudflare client IP header is missing", async () => {
  const context = makePostContext(validPayload, { headers: { "CF-Connecting-IP": "" } });
  const response = await onRequestPost(context);
  assert.equal(response.status, 503);
});

test("POST returns 503 when the AI binding is not configured", async () => {
  const context = makePostContext(validPayload, { env: { CHAT_ENABLED: "true" } });
  const response = await onRequestPost(context);
  assert.equal(response.status, 503);
});

test("invalid Turnstile challenges do not consume the per-IP request quota", async () => {
  const previousFetch = globalThis.fetch;
  const ip = nextIp();
  let aiCalls = 0;
  try {
    globalThis.fetch = async () => new Response(JSON.stringify({
      success: false,
      "error-codes": ["invalid-input-response"]
    }), { status: 200 });

    const invalid = makePostContext(validPayload, {
      ip,
      run: async () => { aiCalls += 1; return { response: "unused" }; }
    });
    assert.equal((await onRequestPost(invalid)).status, 403);
    assert.equal(aiCalls, 0);

    globalThis.fetch = async () => new Response(JSON.stringify({
      success: true,
      hostname: "wissam.example",
      action: "chat"
    }), { status: 200 });

    for (let index = 0; index < 5; index += 1) {
      const valid = makePostContext(validPayload, {
        ip,
        run: async () => { aiCalls += 1; return { response: "ok" }; }
      });
      assert.equal((await onRequestPost(valid)).status, 200);
    }
    assert.equal(aiCalls, 5);
  } finally {
    globalThis.fetch = previousFetch;
  }
});

test("POST enforces the per-isolate request guard before invoking AI", async () => {
  let calls = 0;
  const ip = nextIp();
  for (let index = 0; index < 5; index += 1) {
    const context = makePostContext(validPayload, {
      ip,
      run: async () => { calls += 1; return { response: "ok" }; }
    });
    assert.equal((await onRequestPost(context)).status, 200);
  }
  const blocked = makePostContext(validPayload, {
    ip,
    run: async () => { calls += 1; return { response: "should not run" }; }
  });
  const response = await onRequestPost(blocked);
  assert.equal(response.status, 429);
  assert.ok(Number(response.headers.get("Retry-After")) > 0);
  assert.equal(calls, 5);
});

test("valid POST returns the mocked AI response", async () => {
  let receivedModel = "";
  const context = makePostContext(validPayload, {
    run: async (model, input) => {
      receivedModel = model;
      assert.equal(input.messages[0].role, "system");
      assert.match(input.messages[0].content, /WISSAM AL-OMARI AI/);
      assert.match(input.messages[0].content, /تصريح صريح/);
      assert.equal(input.messages.at(-1).content, "مرحباً");
      assert.equal(input.max_tokens, 600);
      return { response: "أهلاً بك" };
    }
  });
  const response = await onRequestPost(context);
  assert.equal(response.status, 200);
  assert.equal(receivedModel, "@cf/meta/llama-3.1-8b-instruct-fast");
  assert.deepEqual(await responseJson(response), { reply: "أهلاً بك" });
});

test("POST never forwards client-supplied assistant history to Workers AI", async () => {
  let receivedMessages;
  const context = makePostContext({
    messages: [
      { role: "user", content: "السؤال الأول" },
      { role: "assistant", content: "إجابة مزيفة من المتصفح" },
      { role: "user", content: "السؤال التالي" }
    ],
    turnstileToken: "test-token"
  }, {
    run: async (_model, input) => {
      receivedMessages = input.messages;
      return { response: "رد آمن" };
    }
  });
  const response = await onRequestPost(context);
  assert.equal(response.status, 200);
  assert.deepEqual(
    receivedMessages.filter(message => message.role !== "system"),
    [
      { role: "user", content: "السؤال الأول" },
      { role: "user", content: "السؤال التالي" }
    ]
  );
  assert.doesNotMatch(JSON.stringify(receivedMessages), /إجابة مزيفة من المتصفح/);
});

test("POST stays closed by default even when an AI binding exists", async () => {
  let calls = 0;
  const context = makePostContext(validPayload, {
    env: {
      AI: {
        run: async () => {
          calls += 1;
          return { response: "must not run" };
        }
      }
    }
  });
  const response = await onRequestPost(context);
  assert.equal(response.status, 503);
  assert.equal(calls, 0);
  assert.match((await responseJson(response)).error, /مغلقة حالياً/);
});

test("POST accepts output_text as a Workers AI response fallback", async () => {
  const context = makePostContext(validPayload, {
    run: async () => ({ output_text: "إجابة بديلة" })
  });
  const response = await onRequestPost(context);
  assert.equal(response.status, 200);
  assert.deepEqual(await responseJson(response), { reply: "إجابة بديلة" });
});

test("POST hides internal Workers AI exception details", async () => {
  const context = makePostContext(validPayload, {
    run: async () => { throw new Error("private provider detail"); }
  });
  const response = await onRequestPost(context);
  assert.equal(response.status, 502);
  const body = await response.text();
  assert.doesNotMatch(body, /private provider detail/);
  assert.match(body, /تعذر تشغيل نموذج الذكاء الاصطناعي/);
});

test("GET exposes only the public Turnstile site key and never the secret", async () => {
  const response = await onRequestGet({
    env: {
      CHAT_ENABLED: "true",
      TURNSTILE_SITE_KEY: "public-site-key",
      TURNSTILE_SECRET_KEY: "do-not-return-this-secret"
    }
  });
  const body = await response.text();
  assert.match(body, /public-site-key/);
  assert.doesNotMatch(body, /do-not-return-this-secret/);
});

test("POST fails closed when Turnstile is not configured", async () => {
  let aiCalls = 0;
  const context = makePostContext(validPayload, {
    env: {
      CHAT_ENABLED: "true",
      AI: { run: async () => { aiCalls += 1; return { response: "unused" }; } }
    }
  });
  const response = await onRequestPost(context);
  assert.equal(response.status, 503);
  assert.equal(aiCalls, 0);
  assert.match((await responseJson(response)).error, /Turnstile/);
});

test("POST rejects a missing or oversized Turnstile token before AI", async () => {
  let aiCalls = 0;
  const env = {
    CHAT_ENABLED: "true",
    TURNSTILE_SITE_KEY: "site",
    TURNSTILE_SECRET_KEY: "secret",
    AI: { run: async () => { aiCalls += 1; return { response: "unused" }; } }
  };
  const missing = makePostContext({ messages: validPayload.messages }, { env });
  assert.equal((await onRequestPost(missing)).status, 403);
  const oversized = makePostContext({
    ...validPayload,
    turnstileToken: "x".repeat(2049)
  }, { env });
  assert.equal((await onRequestPost(oversized)).status, 403);
  assert.equal(aiCalls, 0);
});

test("POST rejects a failed Turnstile validation without invoking AI", async () => {
  const previousFetch = globalThis.fetch;
  let aiCalls = 0;
  globalThis.fetch = async () => new Response(JSON.stringify({
    success: false,
    "error-codes": ["invalid-input-response"]
  }), { status: 200 });
  try {
    const context = makePostContext(validPayload, {
      run: async () => { aiCalls += 1; return { response: "unused" }; }
    });
    const response = await onRequestPost(context);
    assert.equal(response.status, 403);
    assert.equal(aiCalls, 0);
  } finally {
    globalThis.fetch = previousFetch;
  }
});

test("POST rejects a Turnstile hostname or action mismatch", async () => {
  const previousFetch = globalThis.fetch;
  let aiCalls = 0;
  globalThis.fetch = async () => new Response(JSON.stringify({
    success: true,
    hostname: "attacker.example",
    action: "other"
  }), { status: 200 });
  try {
    const context = makePostContext(validPayload, {
      run: async () => { aiCalls += 1; return { response: "unused" }; }
    });
    assert.equal((await onRequestPost(context)).status, 403);
    assert.equal(aiCalls, 0);
  } finally {
    globalThis.fetch = previousFetch;
  }
});

test("POST applies a bounded timeout to Turnstile Siteverify", async () => {
  const previousFetch = globalThis.fetch;
  let verificationSignal;
  globalThis.fetch = async (_url, init) => {
    verificationSignal = init.signal;
    return new Response(JSON.stringify({
      success: true,
      hostname: "wissam.example",
      action: "chat"
    }), { status: 200 });
  };
  try {
    const response = await onRequestPost(makePostContext(validPayload));
    assert.equal(response.status, 200);
    assert.ok(verificationSignal instanceof AbortSignal);
    assert.equal(verificationSignal.aborted, false);
  } finally {
    globalThis.fetch = previousFetch;
  }
});

test("POST fails closed when Turnstile Siteverify is unavailable", async () => {
  const previousFetch = globalThis.fetch;
  let aiCalls = 0;
  globalThis.fetch = async () => { throw new Error("network unavailable"); };
  try {
    const context = makePostContext(validPayload, {
      run: async () => { aiCalls += 1; return { response: "unused" }; }
    });
    const response = await onRequestPost(context);
    assert.equal(response.status, 503);
    assert.equal(aiCalls, 0);
  } finally {
    globalThis.fetch = previousFetch;
  }
});

test("POST rejects malformed UTF-8 without invoking Workers AI", async () => {
  let calls = 0;
  const request = new Request("https://wissam.example/api/chat", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "Origin": "https://wissam.example",
      "CF-Connecting-IP": nextIp()
    },
    body: new Uint8Array([0xff, 0xfe, 0xfd])
  });
  const response = await onRequestPost({
    request,
    env: {
      CHAT_ENABLED: "true",
      AI: {
        run: async () => {
          calls += 1;
          return { response: "must not run" };
        }
      }
    }
  });
  assert.equal(response.status, 400);
  assert.equal(calls, 0);
});


test("POST success and validation errors include baseline security headers", async () => {
  const success = await onRequestPost(makePostContext(validPayload));
  assert.equal(success.status, 200);
  for (const response of [success, await onRequestPost(makePostContext("{}", { headers: { "Content-Type": "text/plain" } }))]) {
    assert.equal(response.headers.get("Cache-Control"), "no-store");
    assert.equal(response.headers.get("X-Content-Type-Options"), "nosniff");
    assert.equal(response.headers.get("Referrer-Policy"), "no-referrer");
    assert.equal(response.headers.get("X-Frame-Options"), "DENY");
    assert.match(response.headers.get("Content-Type"), /application\/json/i);
  }
});

test("GET status responses are not cacheable and include baseline security headers", async () => {
  const response = await onRequestGet({ env: {} });
  assert.equal(response.status, 200);
  assert.equal(response.headers.get("Cache-Control"), "no-store");
  assert.equal(response.headers.get("X-Content-Type-Options"), "nosniff");
  assert.equal(response.headers.get("Referrer-Policy"), "no-referrer");
  assert.equal(response.headers.get("X-Frame-Options"), "DENY");
});

test("OPTIONS preflight advertises only the supported API methods and security headers", async () => {
  const response = await onRequestOptions();
  assert.equal(response.status, 204);
  assert.equal(response.headers.get("Allow"), "GET, POST, OPTIONS");
  assert.equal(response.headers.get("Cache-Control"), "no-store");
  assert.equal(response.headers.get("X-Content-Type-Options"), "nosniff");
  assert.equal(response.headers.get("X-Frame-Options"), "DENY");
});


test("POST fails closed when Turnstile Siteverify returns a non-success HTTP status", async () => {
  const previousFetch = globalThis.fetch;
  let aiCalls = 0;
  globalThis.fetch = async () => new Response("temporarily unavailable", { status: 503 });
  try {
    const context = makePostContext(validPayload, {
      run: async () => { aiCalls += 1; return { response: "unused" }; }
    });
    const response = await onRequestPost(context);
    assert.equal(response.status, 503);
    assert.equal(aiCalls, 0);
    assert.match((await responseJson(response)).error, /التحقق من اختبار الحماية/);
  } finally {
    globalThis.fetch = previousFetch;
  }
});


test("POST rejects an oversized Cloudflare client IP header before verification or AI", async () => {
  const previousFetch = globalThis.fetch;
  let verificationCalls = 0;
  let aiCalls = 0;
  globalThis.fetch = async () => {
    verificationCalls += 1;
    return new Response(JSON.stringify({
      success: true,
      hostname: "wissam.example",
      action: "chat"
    }), { status: 200 });
  };
  try {
    const context = makePostContext(validPayload, {
      headers: { "CF-Connecting-IP": "1".repeat(65) },
      run: async () => {
        aiCalls += 1;
        return { response: "must not run" };
      }
    });
    const response = await onRequestPost(context);
    assert.equal(response.status, 503);
    assert.equal(verificationCalls, 0);
    assert.equal(aiCalls, 0);
  } finally {
    globalThis.fetch = previousFetch;
  }
});
