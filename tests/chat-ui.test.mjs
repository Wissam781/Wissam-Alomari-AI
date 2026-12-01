import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const html = await readFile(new URL("../chat.html", import.meta.url), "utf8");

test("a q query parameter only pre-fills the prompt and never auto-submits", () => {
  assert.match(html, /Query-string text is prefilled only/);
  assert.match(html, /promptBox\.value=initial\.slice\(0,4000\)/);
  assert.doesNotMatch(html, /sendMessage\(initial\)/);
});

test("chat messages are rendered as text rather than HTML", () => {
  assert.match(html, /body\.textContent=text/);
  assert.doesNotMatch(html, /innerHTML/);
});

test("chat prompt and send control have accessible names", () => {
  assert.match(html, /aria-label="رسالتك إلى WISSAM AL-OMARI AI"/);
  assert.match(html, /aria-label="إرسال الرسالة"/);
});


test("chat requires a Turnstile token and sends it only to the server API", () => {
  assert.ok(html.includes('turnstile.render("#turnstile-container"'));
  assert.ok(html.includes('action:"chat"'));
  assert.ok(html.includes("turnstileToken:challengeToken"));
  assert.ok(html.includes("turnstile.reset(turnstileWidgetId)"));
});
