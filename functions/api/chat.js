const MAX_BODY_BYTES = 24000;
const MAX_MESSAGES = 12;
const MAX_MESSAGE_CHARS = 4000;
const REQUEST_TIMEOUT_MS = 20000;
const SYSTEM_INSTRUCTIONS = "أنت المساعد الذكي لمنصة WISSAM AL-OMARI AI. أجب بوضوح وصدق. لا تدّع تنفيذ إجراءات أو الوصول إلى بيانات غير متاحة. في الأمن السيبراني التزم بالتعليم الدفاعي والاختبارات المصرح بها فقط.";
const LANGUAGE_INSTRUCTIONS = {
  ar: "أجب باللغة العربية فقط، ما لم يطلب المستخدم صراحة لغة أخرى.",
  en: "Reply in English only, unless the user explicitly asks for another language."
};

const PROVIDERS = {
  openai: { key: "OPENAI_API_KEY", model: "OPENAI_MODEL", endpoint: "https://api.openai.com/v1/chat/completions" },
  gemini: { key: "GEMINI_API_KEY", model: "GEMINI_MODEL", endpoint: "https://generativelanguage.googleapis.com/v1beta/openai/chat/completions" },
  groq: { key: "GROQ_API_KEY", model: "GROQ_MODEL", endpoint: "https://api.groq.com/openai/v1/chat/completions" },
  openrouter: { key: "OPENROUTER_API_KEY", model: "OPENROUTER_MODEL", endpoint: "https://openrouter.ai/api/v1/chat/completions" },
  mistral: { key: "MISTRAL_API_KEY", model: "MISTRAL_MODEL", endpoint: "https://api.mistral.ai/v1/chat/completions" }
};

export async function onRequestPost({ request, env }) {
  if (env.AI_ENABLED !== "true") {
    return json({ error: "الذكاء الاصطناعي متوقف حالياً لحماية الرصيد. لم يتم الاتصال بأي مزود." }, 503);
  }
  if (!(request.headers.get("content-type") || "").toLowerCase().includes("application/json")) {
    return json({ error: "يجب إرسال الطلب بصيغة JSON." }, 415);
  }
  const declaredLength = Number(request.headers.get("content-length"));
  if (Number.isFinite(declaredLength) && declaredLength > MAX_BODY_BYTES) {
    return json({ error: "حجم الطلب أكبر من الحد المسموح." }, 413);
  }

  let raw;
  try {
    const reader = request.body?.getReader();
    if (!reader) return json({ error: "جسم الطلب فارغ." }, 400);
    const chunks = [];
    let totalBytes = 0;
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      totalBytes += value.byteLength;
      if (totalBytes > MAX_BODY_BYTES) {
        await reader.cancel();
        return json({ error: "حجم الطلب أكبر من الحد المسموح." }, 413);
      }
      chunks.push(value);
    }
    const bytes = new Uint8Array(totalBytes);
    let offset = 0;
    for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.byteLength; }
    raw = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    return json({ error: "تعذرت قراءة الطلب أو ترميزه." }, 400);
  }

  let body;
  try { body = JSON.parse(raw); }
  catch { return json({ error: "صيغة الطلب غير صحيحة." }, 400); }
  if (!Array.isArray(body.messages) || body.messages.length < 1 || body.messages.length > MAX_MESSAGES) {
    return json({ error: "أرسل من رسالة واحدة إلى 12 رسالة كحد أقصى." }, 400);
  }

  const language = body.language === "en" ? "en" : "ar";
  const messages = [{ role: "system", content: SYSTEM_INSTRUCTIONS + "\\n" + LANGUAGE_INSTRUCTIONS[language] }];
  for (const item of body.messages) {
    if (!item || !["user", "assistant"].includes(item.role) ||
        typeof item.content !== "string" || !item.content.trim() ||
        item.content.length > MAX_MESSAGE_CHARS) {
      return json({ error: "توجد رسالة غير صالحة أو تتجاوز 4000 حرف." }, 400);
    }
    messages.push({ role: item.role, content: item.content.trim() });
  }
  if (messages[messages.length - 1].role !== "user") {
    return json({ error: "يجب أن تكون آخر رسالة من المستخدم." }, 400);
  }

  const configured = getConfiguredProviders(env);
  if (!configured.length) {
    return json({ error: "لا يوجد مزود جاهز. أضف مفتاحاً مشفراً ومعرّف نموذج صحيحاً لمزود واحد على الأقل." }, 503);
  }

  const failed = [];
  for (const provider of configured) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
    try {
      const upstream = await fetch(provider.endpoint, {
        method: "POST",
        headers: {
          "Authorization": "Bearer " + env[provider.key],
          "Content-Type": "application/json"
        },
        body: JSON.stringify({ model: env[provider.model], messages, max_tokens: 800, stream: false }),
        signal: controller.signal
      });
      if (!upstream.ok) {
        failed.push(provider.id);
        continue;
      }
      const result = await upstream.json().catch(() => ({}));
      const content = result?.choices?.[0]?.message?.content;
      const reply = typeof content === "string" ? content :
        Array.isArray(content) ? content.filter(part => part?.type === "text").map(part => part.text || "").join("") : "";
      if (!reply.trim()) {
        failed.push(provider.id);
        continue;
      }
      return json({ reply: reply.trim(), provider: provider.id, fallback_used: failed.length > 0 });
    } catch {
      failed.push(provider.id);
    } finally {
      clearTimeout(timeout);
    }
  }
  return json({ error: "تعذر الحصول على رد من مزودي الذكاء الاصطناعي حالياً. تحقق من المفاتيح ومعرّفات النماذج والحصص." }, 503);
}

export function getConfiguredProviders(env) {
  const order = typeof env.AI_PROVIDER_ORDER === "string"
    ? env.AI_PROVIDER_ORDER.split(",").map(value => value.trim().toLowerCase()).filter(Boolean)
    : Object.keys(PROVIDERS);
  return [...new Set(order)]
    .filter(id => Object.hasOwn(PROVIDERS, id) && !(id === "openai" && env.OPENAI_ENABLED === "false"))
    .map(id => ({ id, ...PROVIDERS[id] }))
    .filter(provider =>
      typeof env[provider.key] === "string" && env[provider.key].trim().length > 0 &&
      typeof env[provider.model] === "string" && env[provider.model].trim().length > 0
    );
}

export function getProviderStatus(env) {
  return Object.entries(PROVIDERS).map(([id, provider]) => ({
    id,
    configured: !(id === "openai" && env.OPENAI_ENABLED === "false") &&
      typeof env[provider.key] === "string" && env[provider.key].trim().length > 0 &&
      typeof env[provider.model] === "string" && env[provider.model].trim().length > 0
  }));
}

export async function onRequestOptions() {
  return new Response(null, { status: 204, headers: { "cache-control": "no-store" } });
}

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", "x-content-type-options": "nosniff" }
  });
}
