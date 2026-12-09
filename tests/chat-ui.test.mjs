import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { runInNewContext } from "node:vm";

const html = await readFile(new URL("../chat.html", import.meta.url), "utf8");

test("a q query parameter only pre-fills the prompt and never auto-submits", () => {
  assert.match(html, /Query-string text is prefilled only/);
  assert.match(html, /promptBox\\.value=initial\\.slice\\(0,4000\\)/);
  assert.doesNotMatch(html, /sendMessage\\(initial\\)/);
});

test("chat messages are rendered as text rather than HTML", () => {
  assert.match(html, /body\\.textContent=text/);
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
  const match = html.match(/const history=\\[\\];\\s*(function rememberMessage\\(message\\)\\{[\\s\\S]*?\\})\\s*let turnstileToken/);
  assert.ok(match, "rememberMessage function should be present");
  const sandbox = { history: [] };
  runInNewContext(match[1] + `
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
  assert.match(match[1], /history\\.splice\\(0,2\\)/);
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
