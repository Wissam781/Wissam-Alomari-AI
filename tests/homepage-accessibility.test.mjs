import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const html = await readFile(new URL("../index.html", import.meta.url), "utf8");

test("homepage provides a skip link and a labelled semantic navigation region", () => {
  assert.match(html, /href="#mainContent">تخطي إلى المحتوى الرئيسي/);
  assert.match(html, /<main class="main" id="mainContent">/);
  assert.match(html, /<nav class="nav" aria-label="التنقل الرئيسي">/);
});

test("mobile menu exposes and updates its expanded state", () => {
  assert.match(html, /aria-controls="sidebar" aria-expanded="false"/);
  assert.match(html, /setAttribute\('aria-expanded',String\(isOpen\)\)/);
});

test("icon-only and form controls have Arabic accessible names", () => {
  assert.match(html, /aria-label="الإشعارات"/);
  assert.match(html, /aria-label="ابحث عما تريد إنجازه"/);
  assert.match(html, /aria-label="اختر لغة الواجهة"/);
});

test("keyboard focus remains visible in the royal gold theme", () => {
  assert.match(html, /:focus-visible\{outline:2px solid var\(--gold2\)/);
});

test("the approved falcon emblem has an accessible description", () => {
  assert.match(html, /role="img" aria-label="الصقر الذهبي"/);
});


test("all clickable service cards expose button semantics and keyboard activation", () => {
  const cards = [...html.matchAll(/<div class="card"[^>]*onclick="showSection\\('[^']+'\\)"[^>]*>/g)];
  assert.equal(cards.length, 16);
  assert.ok(cards.every(([tag]) => /role="button"/.test(tag) && /tabindex="0"/.test(tag)));
  assert.match(html, /card\\.addEventListener\\("keydown",event=>\\{[\\s\\S]*?event\\.key==="Enter"\\|\\|event\\.key===" "[\\s\\S]*?card\\.click\\(\\)/);
});
