const MAX_BODY_BYTES = 24000;
const MAX_MESSAGES = 12;
const MAX_MESSAGE_CHARS = 4000;
const SYSTEM_INSTRUCTIONS = "أنت المساعد الذكي لمنصة WISSAM AL-OMARI AI. أجب بلغة المستخدم بوضوح وصدق. لا تدّع تنفيذ إجراءات أو الوصول إلى بيانات غير متاحة. في الأمن السيبراني التزم بالتعليم الدفاعي والاختبارات المصرح بها فقط.";

const PROVIDERS = {
  openai: { key: "OPENAI_API_KEY", model: "OPENAI_MODEL", fallbackModel: "gpt-6-luna", endpoint: "https://api.openai.com/v1/chat/completions" },
  gemini: { key: "GEMINI_API_KEY", model: "GEMINI_MODEL", fallbackModel: "gemini-3.5-flash", endpoint: "https://generativelanguage.googleapis.com/v1beta/openai/chat/completions" },
  groq: { key: "GROQ_API_KEY", model: "GROQ_MODEL", fallbackModel: "llama-3.3-70b-versatile", endpoint: "https://api.groq.com/openai/v1/chat/completions" },
  cloudflare: { key: "CLOUDFLARE_API_TOKEN", model: "CLOUDFLARE_MODEL", fallbackModel: "@cf/meta/llama-3.1-8b-instruct", endpoint: env => env.CLOUDFLARE_ACCOUNT_ID ? "https://api.cloudflare.com/client/v4/accounts/" + env.CLOUDFLARE_ACCOUNT_ID + "/ai/v1/chat/completions" : null },
  openrouter: { key: "OPENROUTER_API_KEY", model: "OPENROUTER_MODEL", fallbackModel: "meta-llama/llama-3.3-70b-instruct:free", endpoint: "https://openrouter.ai/api/v1/chat/completions" },
  mistral: { key: "MISTRAL_API_KEY", model: "MISTRAL_MODEL", fallbackModel: "mistral-small-latest", endpoint: "https://api.mistral.ai/v1/chat/completions" },
  cohere: { key: "COHERE_API_KEY", model: "COHERE_MODEL", fallbackModel: "command-a-plus-05-2026", endpoint: "https://api.cohere.ai/compatibility/v1/chat/completions" },
  nvidia: { key: "NVIDIA_API_KEY", model: "NVIDIA_MODEL", fallbackModel: "meta/llama-3.3-70b-instruct", endpoint: "https://integrate.api.nvidia.com/v1/chat/completions" },
  sambanova: { key: "SAMBANOVA_API_KEY", model: "SAMBANOVA_MODEL", fallbackModel: "Meta-Llama-3.3-70B-Instruct", endpoint: "https://api.sambanova.ai/v1/chat/completions" }
};

export async function onRequestPost({ request, env }) {
  if (env.AI_ENABLED !== "true" && env.OPENAI_ENABLED !== "true") {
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

  const messages = [{ role: "system", content: SYSTEM_INSTRUCTIONS }];
  for (const item of body.messages) {
    if (!item || !["user", "assistant"].includes(item.role) || typeof item.content !== "string" ||
        !item.content.trim() || item.content.length > MAX_MESSAGE_CHARS) {
      return json({ error: "توجد رسالة غير صالحة أو تتجاوز 4000 حرف." }, 400);
    }
    messages.push({ role: item.role, content: item.content.trim() });
  }
  if (messages[messages.length - 1].role !== "user") {
    return json({ error: "يجب أن تكون آخر رسالة من المستخدم." }, 400);
  }

  const configured = getConfiguredProviders(env);
  if (!configured.length) {
    return json({ error: "لا يوجد مزود ذكاء اصطناعي مضبوط. أضف مفاتيح المزودين إلى أسرار Cloudflare." }, 503);
  }

  const failed = [];
  for (const provider of configured) {
    const endpoint = typeof provider.endpoint === "function" ? provider.endpoint(env) : provider.endpoint;
    if (!endpoint) { failed.push(provider.id); continue; }
    try {
      const providerMessages = provider.id === "cohere"
        ? messages.map(message => message.role === "system" ? { ...message, role: "developer" } : message)
        : messages;
      const upstream = await fetch(endpoint, {
        method: "POST",
        headers: { "Authorization": "Bearer " + env[provider.key], "Content-Type": "application/json" },
        body: JSON.stringify({
          model: env[provider.model] || provider.fallbackModel,
          messages: providerMessages,
          max_tokens: 800,
          stream: false
        }),
        signal: AbortSignal.timeout(25000)
      });
      if (!upstream.ok) {
        console.warn("AI provider unavailable:", provider.id, upstream.status);
        failed.push(provider.id);
        if ([400, 413, 415, 422].includes(upstream.status)) {
          return json({ error: "رفض مزود الذكاء الاصطناعي الطلب بسبب إعداد أو صيغة غير مقبولة." }, 502);
        }
        continue;
      }
      const result = await upstream.json().catch(() => ({}));
      const content = result?.choices?.[0]?.message?.content;
      const reply = typeof content === "string" ? content :
        Array.isArray(content) ? content.filter(part => part?.type === "text").map(part => part.text || "").join("") : "";
      if (!reply.trim()) { failed.push(provider.id); continue; }
      return json({
        reply: reply.trim(),
        provider: provider.id,
        model: env[provider.model] || provider.fallbackModel,
        fallback_used: failed.length > 0
      });
    } catch {
      console.warn("AI provider connection failed:", provider.id);
      failed.push(provider.id);
    }
  }
  return json({ error: "تعذر الحصول على رد من مزودي الذكاء الاصطناعي حالياً. تحقق من المفاتيح والحصص وحدود الخدمة." }, 503);
}

export function getConfiguredProviders(env) {
  const order = typeof env.AI_PROVIDER_ORDER === "string"
    ? env.AI_PROVIDER_ORDER.split(",").map(value => value.trim().toLowerCase()).filter(Boolean)
    : Object.keys(PROVIDERS);
  return [...new Set(order)]
    .filter(id => PROVIDERS[id])
    .map(id => ({ id, ...PROVIDERS[id] }))
    .filter(provider => typeof env[provider.key] === "string" && env[provider.key].length > 0)
    .filter(provider => provider.id !== "cloudflare" || Boolean(env.CLOUDFLARE_ACCOUNT_ID));
}

export function getProviderStatus(env) {
  return Object.entries(PROVIDERS).map(([id, provider]) => ({
    id,
    configured: typeof env[provider.key] === "string" && env[provider.key].length > 0 &&
      (id !== "cloudflare" || Boolean(env.CLOUDFLARE_ACCOUNT_ID)),
    model: env[provider.model] || provider.fallbackModel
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
