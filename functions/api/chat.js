const MAX_BODY_BYTES = 24000;
const MAX_MESSAGES = 12;
const MAX_MESSAGE_CHARS = 4000;
const SYSTEM_INSTRUCTIONS = "أنت المساعد الذكي لمنصة WISSAM AL-OMARI AI. أجب بلغة المستخدم بوضوح وصدق. لا تدّع تنفيذ إجراءات أو الوصول إلى بيانات غير متاحة. في الأمن السيبراني التزم بالتعليم الدفاعي والاختبارات المصرح بها فقط.";

const PROVIDERS = {
  openai: {
    enabled: "OPENAI_ENABLED",
    key: "OPENAI_API_KEY"
  },
  gemini: {
    enabled: "GEMINI_ENABLED",
    key: "GEMINI_API_KEY"
  },
  groq: {
    enabled: "GROQ_ENABLED",
    key: "GROQ_API_KEY"
  },
  anthropic: {
    enabled: "ANTHROPIC_ENABLED",
    key: "ANTHROPIC_API_KEY"
  }
};

export async function onRequestPost({ request, env }) {
  const configuredOrder = typeof env.AI_PROVIDER_ORDER === "string"
    ? env.AI_PROVIDER_ORDER.split(",").map(value => value.trim().toLowerCase()).filter(Boolean)
    : ["openai", "gemini", "groq", "anthropic"];
  const order = [...new Set(configuredOrder)].filter(name => PROVIDERS[name]);
  const available = order.filter(name => {
    const provider = PROVIDERS[name];
    return env[provider.enabled] === "true" && typeof env[provider.key] === "string" && env[provider.key].length > 0;
  });

  if (available.length === 0) {
    return json({
      error: "لم يتم تفعيل أي مزود ذكاء اصطناعي. جميع المزودين متوقفون افتراضياً لحماية الرصيد."
    }, 503);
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
    for (const chunk of chunks) {
      bytes.set(chunk, offset);
      offset += chunk.byteLength;
    }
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

  const messages = [];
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

  const failures = [];
  for (const name of available) {
    try {
      const reply = await requestProvider(name, messages, env);
      if (reply) return json({ reply, provider: name });
      failures.push(name);
    } catch (error) {
      const status = Number(error?.status || 0);
      console.error("AI provider unavailable:", name, status || "network_error", error?.code || "unknown");
      failures.push(name);
      // Try another explicitly enabled provider for temporary, access, or configuration failures.
      if (status && ![401, 403, 404, 408, 409, 425, 429].includes(status) && status < 500) {
        return json({ error: "تعذر معالجة الطلب بسبب بيانات أو صيغة غير مقبولة من مزود الذكاء الاصطناعي." }, 400);
      }
    }
  }

  return json({
    error: failures.length > 1
      ? "تعذر الوصول إلى مزودي الذكاء الاصطناعي المفعّلين حالياً."
      : "تعذر على مزود الذكاء الاصطناعي معالجة الطلب حالياً."
  }, 502);
}

async function requestProvider(name, messages, env) {
  const config = PROVIDERS[name];
  const apiKey = env[config.key];

  if (name === "openai") {
    const model = env.OPENAI_MODEL;
    if (!model) throw providerError(404, "OPENAI_MODEL_NOT_CONFIGURED");
    const response = await fetch("https://api.openai.com/v1/responses", {
      method: "POST",
      headers: { "Authorization": `Bearer ${apiKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        model,
        instructions: SYSTEM_INSTRUCTIONS,
        input: messages,
        max_output_tokens: 800,
        store: false
      })
    });
    const result = await response.json().catch(() => ({}));
    if (!response.ok) throw providerError(response.status, result?.error?.code);
    const reply = typeof result.output_text === "string"
      ? result.output_text
      : (result.output || [])
          .filter(item => item.type === "message")
          .flatMap(item => item.content || [])
          .filter(item => item.type === "output_text")
          .map(item => item.text || "")
          .join("");
    return reply.trim();
  }

  if (name === "groq") {
    const model = env.GROQ_MODEL;
    if (!model) throw providerError(404, "GROQ_MODEL_NOT_CONFIGURED");
    const response = await fetch("https://api.groq.com/openai/v1/chat/completions", {
      method: "POST",
      headers: { "Authorization": `Bearer ${apiKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        model,
        messages: [{ role: "system", content: SYSTEM_INSTRUCTIONS }, ...messages],
        max_tokens: 800
      })
    });
    const result = await response.json().catch(() => ({}));
    if (!response.ok) throw providerError(response.status, result?.error?.code);
    return (result.choices?.[0]?.message?.content || "").trim();
  }

  if (name === "gemini") {
    const model = env.GEMINI_MODEL;
    if (!model) throw providerError(404, "GEMINI_MODEL_NOT_CONFIGURED");
    const contents = messages.map(item => ({
      role: item.role === "assistant" ? "model" : "user",
      parts: [{ text: item.content }]
    }));
    const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`, {
      method: "POST",
      headers: { "x-goog-api-key": apiKey, "Content-Type": "application/json" },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: SYSTEM_INSTRUCTIONS }] },
        contents,
        generationConfig: { maxOutputTokens: 800 }
      })
    });
    const result = await response.json().catch(() => ({}));
    if (!response.ok) throw providerError(response.status, result?.error?.status);
    return (result.candidates?.[0]?.content?.parts || []).map(part => part.text || "").join("").trim();
  }

  if (name === "anthropic") {
    const model = env.ANTHROPIC_MODEL;
    if (!model) throw providerError(404, "ANTHROPIC_MODEL_NOT_CONFIGURED");
    const response = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "x-api-key": apiKey,
        "anthropic-version": env.ANTHROPIC_VERSION || "2023-06-01",
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        model,
        system: SYSTEM_INSTRUCTIONS,
        messages,
        max_tokens: 800
      })
    });
    const result = await response.json().catch(() => ({}));
    if (!response.ok) throw providerError(response.status, result?.error?.type);
    return (result.content || []).filter(item => item.type === "text").map(item => item.text || "").join("").trim();
  }

  throw providerError(404, "UNKNOWN_PROVIDER");
}

function providerError(status, code) {
  const error = new Error("AI provider request failed");
  error.status = status;
  error.code = code || "provider_error";
  return error;
}

export async function onRequestOptions() {
  return new Response(null, { status: 204, headers: { "cache-control": "no-store" } });
}

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "no-store",
      "x-content-type-options": "nosniff"
    }
  });
}
