import { json, readJson, validOrigin, currentUser, randomToken, hitLimit } from "../../_lib/auth.js";
import { getConfiguredProviders } from "../chat.js";

const MAX_MESSAGE_CHARS = 2000;
const TIMEOUT_MS = 12000;

export async function onRequestGet({ request, env }) {
  if (!env.DB) return json({ error: "قاعدة البيانات غير مربوطة بعد." }, 503);
  const user = await currentUser(request, env);
  if (!user) return json({ error: "سجل الدخول أولاً." }, 401);
  const url = new URL(request.url);
  const conversationId = url.searchParams.get("conversationId") || "";
  const language = ["ar", "en"].includes(url.searchParams.get("language")) ? url.searchParams.get("language") : "ar";
  if (!conversationId || conversationId.length > 64) return json({ error: "معرّف المحادثة غير صالح." }, 400);
  const member = await env.DB.prepare("SELECT 1 AS ok FROM dm_participants WHERE conversation_id = ? AND user_id = ?")
    .bind(conversationId, user.id).first();
  if (!member) return json({ error: "لا تملك صلاحية الوصول إلى هذه المحادثة." }, 403);
  const result = await env.DB.prepare(`SELECT m.id, m.sender_id, u.display_name AS sender_name, m.body AS original_text,
    COALESCE(t.translated_body, m.body) AS display_text, t.target_language AS translated_language, m.created_at
    FROM dm_messages m JOIN users u ON u.id = m.sender_id
    LEFT JOIN dm_message_translations t ON t.message_id = m.id AND t.target_language = ?
    WHERE m.conversation_id = ? AND m.deleted_at IS NULL
    ORDER BY m.created_at DESC LIMIT 100`).bind(language, conversationId).all();
  return json({ messages: (result.results || []).reverse(), language });
}

export async function onRequestPost({ request, env }) {
  if (!env.DB) return json({ error: "قاعدة البيانات غير مربوطة بعد." }, 503);
  if (!validOrigin(request)) return json({ error: "مصدر الطلب غير مسموح." }, 403);
  const user = await currentUser(request, env);
  if (!user) return json({ error: "سجل الدخول أولاً." }, 401);
  const parsed = await readJson(request, 6000);
  if (parsed.error) return json({ error: parsed.error }, parsed.status);
  const conversationId = parsed.value?.conversationId;
  const body = typeof parsed.value?.text === "string" ? parsed.value.text.trim() : "";
  if (typeof conversationId !== "string" || !conversationId || conversationId.length > 64 ||
      !body || body.length > MAX_MESSAGE_CHARS) {
    return json({ error: "تحقق من المحادثة والنص؛ الحد الأقصى 2000 حرف." }, 400);
  }
  const member = await env.DB.prepare("SELECT 1 AS ok FROM dm_participants WHERE conversation_id = ? AND user_id = ?")
    .bind(conversationId, user.id).first();
  if (!member) return json({ error: "لا تملك صلاحية الإرسال في هذه المحادثة." }, 403);
  if (!(await hitLimit(env.DB, "dm-send:" + user.id, 40, 900))) {
    return json({ error: "وصلت إلى حد الإرسال المؤقت. حاول لاحقاً." }, 429);
  }
  const now = new Date().toISOString(), id = randomToken(16);
  await env.DB.prepare("INSERT INTO dm_messages (id, conversation_id, sender_id, body, created_at) VALUES (?, ?, ?, ?, ?)")
    .bind(id, conversationId, user.id, body, now).run();

  const recipients = await env.DB.prepare(`SELECT u.id, u.preferred_language FROM dm_participants p
    JOIN users u ON u.id = p.user_id WHERE p.conversation_id = ? AND p.user_id != ? AND u.status = 'active'`)
    .bind(conversationId, user.id).all();
  const sender = await env.DB.prepare("SELECT preferred_language FROM users WHERE id = ?").bind(user.id).first();
  const senderLanguage = sender?.preferred_language || "ar";
  let translatedCount = 0;
  if (env.AI_ENABLED === "true" && recipients.results?.length &&
      await hitLimit(env.DB, "dm-translate:" + user.id, 20, 900)) {
    const providers = getConfiguredProviders(env);
    const languages = [...new Set(recipients.results.map(x => x.preferred_language || "ar"))]
      .filter(language => language !== senderLanguage);
    for (const language of languages) {
      const translated = await translateForLanguage(body, language, providers, env);
      if (!translated) continue;
      await env.DB.prepare("INSERT OR REPLACE INTO dm_message_translations (message_id, target_language, translated_body, provider, created_at) VALUES (?, ?, ?, ?, ?)")
        .bind(id, language, translated.text, translated.provider, new Date().toISOString()).run();
      translatedCount++;
    }
  }
  return json({ success: true, messageId: id, translation: translatedCount ? "ready" : env.AI_ENABLED === "true" ? "unavailable" : "disabled" }, 201);
}

async function translateForLanguage(text, language, providers, env) {
  const target = language === "en" ? "English" : "Arabic";
  for (const provider of providers) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), TIMEOUT_MS);
    try {
      const response = await fetch(provider.endpoint, {
        method: "POST",
        headers: { "Authorization": "Bearer " + env[provider.key], "Content-Type": "application/json" },
        body: JSON.stringify({
          model: env[provider.model],
          messages: [
            { role: "system", content: "Translate the message into " + target + ". Preserve its meaning, names, numbers, links, line breaks, and tone. Return only the translation." },
            { role: "user", content: text }
          ],
          max_tokens: 900,
          stream: false
        }),
        signal: controller.signal
      });
      if (!response.ok) continue;
      const data = await response.json().catch(() => ({}));
      const value = data?.choices?.[0]?.message?.content;
      const output = typeof value === "string" ? value.trim() :
        Array.isArray(value) ? value.filter(part => part?.type === "text").map(part => part.text || "").join("").trim() : "";
      if (output) return { text: output, provider: provider.id };
    } catch {
      // Try the next configured provider.
    } finally {
      clearTimeout(timeout);
    }
  }
  return null;
}
