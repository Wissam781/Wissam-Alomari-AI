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


test("browser chat keeps only the latest twelve messages in memory", () => {
  assert.match(html, /function rememberMessage\\(message\\)\\{[\\s\\S]*?history\\.push\\(message\\);[\\s\\S]*?if\\(history\\.length>12\\)history\\.splice\\(0,history\\.length-12\\);[\\s\\S]*?\\}/);
  assert.match(html, /rememberMessage\\(\\{role:"user",content:text\\}\\)/);
  assert.match(html, /rememberMessage\\(\\{role:"assistant",content:answer\\}\\)/);
  assert.match(html, /messages:history\\.slice\\(-12\\)/);
});


test("chat status is announced and the page is labelled as a preview, not a private account", () => {
  assert.match(html, /id="connection" role="status" aria-live="polite" aria-atomic="true"/);
  assert.match(html, /CHAT PREVIEW • API DISABLED BY DEFAULT/);
  assert.doesNotMatch(html, /PRIVATE AI CONVERSATION/);
});

test("chat preserves the prompt until the challenge is ready and blocks duplicate submits", () => {
  const submit = html.match(/form\\.addEventListener\\("submit",event=>\\{([\\s\\S]*?)\\n\\}\\);/);
  assert.ok(submit);
  assert.match(submit[1], /if\\(sending\\)return/);
  assert.match(submit[1], /if\\(!chatReady\\|\\|!turnstileToken\\)/);
  assert.ok(submit[1].indexOf("if(!chatReady||!turnstileToken)") < submit[1].indexOf("sendMessage(value)"));
  assert.doesNotMatch(submit[1], /promptBox\\.value=""/);

  const sender = html.match(/async function sendMessage\\(text\\)\\{([\\s\\S]*?)\\n\\}/);
  assert.ok(sender);
  assert.match(sender[1], /if\\(sending\\)return/);
  assert.ok(sender[1].indexOf("if(!chatReady||!turnstileToken)") < sender[1].indexOf('promptBox.value=""'));
});
