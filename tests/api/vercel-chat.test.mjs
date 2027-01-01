import test from "node:test";
import assert from "node:assert/strict";
import handler from "../../api/chat.js";

function mockResponse() {
  return {
    statusCode: 200,
    headers: {},
    body: undefined,
    ended: false,
    setHeader(name, value) { this.headers[name.toLowerCase()] = value; },
    status(code) { this.statusCode = code; return this; },
    json(value) { this.body = value; return this; },
    end() { this.ended = true; return this; }
  };
}

test("Vercel API GET remains disabled and does not disclose provider configuration", async () => {
  const previous = {
    CHAT_ENABLED: process.env.CHAT_ENABLED,
    ALLOWED_ORIGIN: process.env.ALLOWED_ORIGIN
  };
  process.env.CHAT_ENABLED = "false";
  process.env.ALLOWED_ORIGIN = "https://wissam781.github.io";
  try {
    const req = { method: "GET", headers: { origin: "https://wissam781.github.io" } };
    const res = mockResponse();
    await handler(req, res);
    assert.equal(res.statusCode, 200);
    assert.equal(res.body.chatEnabled, false);
    assert.equal(res.body.status, "disabled");
    assert.equal(res.body.turnstileSiteKey, null);
    assert.equal(res.headers["access-control-allow-origin"], "https://wissam781.github.io");
    assert.equal(res.headers["cache-control"], "no-store");
  } finally {
    if (previous.CHAT_ENABLED === undefined) delete process.env.CHAT_ENABLED;
    else process.env.CHAT_ENABLED = previous.CHAT_ENABLED;
    if (previous.ALLOWED_ORIGIN === undefined) delete process.env.ALLOWED_ORIGIN;
    else process.env.ALLOWED_ORIGIN = previous.ALLOWED_ORIGIN;
  }
});

test("Vercel API rejects a foreign origin before processing a request", async () => {
  const previous = process.env.ALLOWED_ORIGIN;
  process.env.ALLOWED_ORIGIN = "https://wissam781.github.io";
  try {
    const req = { method: "POST", headers: { origin: "https://example.invalid" }, body: "not-json" };
    const res = mockResponse();
    await handler(req, res);
    assert.equal(res.statusCode, 403);
    assert.match(res.body.error, /مصدر الطلب غير مسموح/);
  } finally {
    if (previous === undefined) delete process.env.ALLOWED_ORIGIN;
    else process.env.ALLOWED_ORIGIN = previous;
  }
});
