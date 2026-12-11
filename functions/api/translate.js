import { json, readJson, validOrigin, currentUser, hitLimit } from "../_lib/auth.js";
import { getConfiguredProviders } from "./chat.js";

const MAX_TEXT_CHARS = 2000;
const REQUEST_TIMEOUT_MS = 15000;

export async function onRequestPost({ request, env }) {
  if (!env.DB) return json({ error: "قاعدة البيانات غير مربوطة بعد." }, 503);
  if (!validOrigin(request)) return json({ error: "مصدر الطلب غير مسموح." }, 403);
  const user = await currentUser(request, env);
  if (!user) return json({ error: "سجّل الدخول لاستخدام الترجمة." }, 401);

  const parsed = await readJson(request, 6000);
  if (parsed.error) return json({ error: parsed.error }, parsed.status);
  const text = typeof parsed.value?.text === "string" ? parsed.value.text.trim() : "";
  const targetLanguage = parsed.value?.targetLanguage === "en" ? "en" :
    parsed.value?.targetLanguage === "ar" ? "ar" : "";
  if (!text || text.length > MAX_TEXT_CHARS || !targetLanguage) {
    return json({ error: "أرسل نصاً من 1 إلى 2000 حرف وحدد لغة الهدف ar أو en." }, 400);
  }
  if (env.AI_ENABLED !== "true") {
    return json({ error: "الترجمة الذكية متوقفة حالياً لحماية الرصيد." }, 503);
  }
  if (!(await hitLimit(env.DB, "translate:" + user.id, 30, 900))) {
    return json({ error: "وصلت إلى حد الترجمة المؤقت. حاول بعد 15 دقيقة." }, 429);
  }

  const providers = getConfiguredProviders(env);
  if (!providers.length) return json({ error: "لا يوجد مزود ترجمة مهيأ حالياً." }, 503);
  const targetName = targetLanguage === "en" ? "English" : "Arabic";
  for (const provider of providers) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
    try {
      const upstream = await fetch(provider.endpoint, {
        method: "POST",
        headers: {
          "Authorization": "Bearer " + env[provider.key],
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          model: env[provider.model],
          messages: [
            { role: "system", content: "Translate the user's text into " + targetName + ". Detect the source language automatically. Preserve meaning, names, numbers, links, line breaks, and tone. Return only the translation; do not answer the message or add commentary." },
            { role: "user", content: text }
          ],
          max_tokens: 1000,
          stream: false
        }),
        signal: controller.signal
      });
      if (!upstream.ok) continue;
      const result = await upstream.json().catch(() => ({}));
      const translated = result?.choices?.[0]?.message?.content;
      const output = typeof translated === "string" ? translated.trim() :
        Array.isArray(translated) ? translated.filter(part => part?.type === "text").map(part => part.text || "").join("").trim() : "";
      if (output) return json({ translatedText: output, targetLanguage, provider: provider.id });
    } catch {
      // Try the next configured provider.
    } finally {
      clearTimeout(timeout);
    }
  }
  return json({ error: "تعذرت الترجمة الآن. حاول لاحقاً." }, 503);
}

export async function onRequestOptions() {
  return new Response(null, { status: 204, headers: { "cache-control": "no-store" } });
}
