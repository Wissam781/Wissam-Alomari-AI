import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { runInNewContext } from "node:vm";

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

test("browser history retains complete turns and never starts with an assistant message", () => {
  const start = html.indexOf("function rememberMessage(message){");
  assert.notEqual(start, -1, "rememberMessage function should be present");
  const end = html.indexOf("\n}", start);
  assert.notEqual(end, -1, "rememberMessage function should close");
  const functionSource = html.slice(start, end + 2);
  const sandbox = { history: [] };
  runInNewContext(functionSource + `
    for (let turn = 1; turn <= 7; turn += 1) {
      rememberMessage({ role: "user", content: "question " + turn });
      rememberMessage({ role: "assistant", content: "answer " + turn });
    }
    rememberMessage({ role: "user", content: "question 8" });
  `, sandbox);
  assert.equal(sandbox.history.length, 11);
  assert.equal(sandbox.history[0].role, "user");
  assert.equal(sandbox.history.at(-1).role, "user");
  assert.deepEqual(Array.from(sandbox.history, item => item.role), [
    "user", "assistant", "user", "assistant", "user",
    "assistant", "user", "assistant", "user", "assistant", "user"
  ]);
  assert.ok(functionSource.includes("history.splice(0,2)"));
});

test("Turnstile errors do not permanently disable a recoverable chat challenge", () => {
  const errorStart = html.indexOf('"error-callback"(){');
  assert.notEqual(errorStart, -1, "Turnstile error callback should be present");
  const errorEnd = html.indexOf("\\n  }", errorStart);
  assert.notEqual(errorEnd, -1, "Turnstile error callback should close");
  const errorCallback = html.slice(errorStart, errorEnd);
  assert.ok(errorCallback.includes('turnstileToken=""'));
  assert.ok(!errorCallback.includes("chatReady=false"), "challenge failure must not clear server/configuration readiness");
  assert.ok(errorCallback.includes("updateSendAvailability()"), "empty token must keep sending disabled");

  const successStart = html.indexOf("callback(token){");
  const successEnd = html.indexOf("\\n  },", successStart);
  assert.notEqual(successStart, -1);
  assert.notEqual(successEnd, -1);
  const successCallback = html.slice(successStart, successEnd);
  assert.ok(successCallback.includes("turnstileToken=token"), "a recovered challenge should restore a fresh token");
  assert.ok(successCallback.includes("updateSendAvailability()"));
});

test("chat status is announced and the page is labelled as a preview, not a private account", () => {
  assert.match(html, /id="connection" role="status" aria-live="polite" aria-atomic="true"/);
  assert.match(html, /CHAT PREVIEW • API DISABLED BY DEFAULT/);
  assert.doesNotMatch(html, /PRIVATE AI CONVERSATION/);
});

test("chat preserves the prompt until the challenge is ready and blocks duplicate submits", () => {
  const submitStart = html.indexOf('form.addEventListener("submit",event=>{');
  assert.notEqual(submitStart, -1);
  const submitEnd = html.indexOf("\n});", submitStart);
  assert.notEqual(submitEnd, -1);
  const submit = html.slice(submitStart, submitEnd);
  assert.ok(submit.includes("if(sending)return"));
  assert.ok(submit.includes("if(!chatReady||!turnstileToken)"));
  assert.ok(submit.indexOf("if(!chatReady||!turnstileToken)") < submit.indexOf("sendMessage(value)"));
  assert.ok(!submit.includes('promptBox.value=""'));

  const senderStart = html.indexOf("async function sendMessage(text){");
  const senderEnd = html.indexOf("\n}", senderStart);
  assert.notEqual(senderStart, -1);
  assert.notEqual(senderEnd, -1);
  const sender = html.slice(senderStart, senderEnd);
  assert.ok(sender.includes("if(sending)return"));
  assert.ok(sender.indexOf("if(!chatReady||!turnstileToken)") < sender.indexOf('promptBox.value=""'));
});
