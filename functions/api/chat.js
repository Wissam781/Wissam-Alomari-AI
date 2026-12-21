const MODEL = "@cf/meta/llama-3.1-8b-instruct-fast";
const MAX_REQUEST_BYTES = 72 * 1024;
const MAX_MESSAGES = 12;
const MAX_MESSAGE_CHARS = 4000;
const MAX_TOTAL_CHARS = 16000;
const RATE_LIMIT = 5;
const RATE_WINDOW_MS = 60_000;
const MAX_RATE_LIMIT_KEYS = 2000;
const MAX_TURNSTILE_TOKEN_CHARS = 2048;
const TURNSTILE_VERIFY_URL = "https://challenges.cloudflare.com/turnstile/v0/siteverify";
const TURNSTILE_TIMEOUT_MS = 8000;

// Best-effort, per-isolate guard only. Public access still needs account-level
// WAF/rate limiting, authenticated user quotas, and the verified challenge below.
const rateLimitBuckets = new Map();

export async function onRequestGet({ env }) {
  const chatEnabled = env?.CHAT_ENABLED === "true";
  // While the feature is closed, do not disclose whether provider bindings or
  // challenge credentials have been configured in this environment.
  if (!chatEnabled) {
    return json({
      status: "disabled",
      aiBindingConfigured: false,
      chatEnabled: false,
      turnstileConfigured: false,
      turnstileSiteKey: null
    });
  }

  const aiBindingConfigured = typeof env?.AI?.run === "function";
  const turnstileSiteKey = typeof env?.TURNSTILE_SITE_KEY === "string"
    ? env.TURNSTILE_SITE_KEY.trim()
    : "";
  const turnstileSecretConfigured = typeof env?.TURNSTILE_SECRET_KEY === "string" &&
    Boolean(env.TURNSTILE_SECRET_KEY.trim());
  const turnstileConfigured = Boolean(turnstileSiteKey && turnstileSecretConfigured);
  const status = aiBindingConfigured && turnstileConfigured
    ? "provider_and_challenge_configured"
    : "needs_configuration";
  return json({
    status,
    aiBindingConfigured,
    chatEnabled,
    turnstileConfigured,
    turnstileSiteKey: turnstileConfigured ? turnstileSiteKey : null
  });
}

export async function onRequestPost({ request, env }) {
  // Fail closed until the owner explicitly enables the preview chat.
  if (env?.CHAT_ENABLED !== "true") {
    return json({ error: "المحادثة الذكية مغلقة حالياً حتى يوافق المالك على تفعيلها للمعاينة." }, 503);
  }

  const origin = request.headers.get("Origin");
  if (!origin) {
    return json({ error: "يجب إرسال الطلب من واجهة المنصة نفسها." }, 403);
  }
  try {
    if (new URL(origin).origin !== new URL(request.url).origin) {
      return json({ error: "مصدر الطلب غير مسموح." }, 403);
    }
  } catch {
    return json({ error: "مصدر الطلب غير صالح." }, 403);
  }

  const contentType = request.headers.get("Content-Type") || "";
  if (!/^application\/json(?:\s*;|$)/i.test(contentType.trim())) {
    return json({ error: "يجب إرسال الطلب بصيغة JSON." }, 415);
  }

  const contentLength = request.headers.get("Content-Length");
  if (contentLength !== null) {
    const normalizedLength = contentLength.trim();
    if (!/^\d+$/.test(normalizedLength)) {
      return json({ error: "حجم الطلب غير صالح." }, 400);
    }
    const declaredLength = Number(normalizedLength);
    if (!Number.isSafeInteger(declaredLength) || declaredLength < 0) {
      return json({ error: "حجم الطلب غير صالح." }, 400);
    }
    if (declaredLength > MAX_REQUEST_BYTES) {
      return json({ error: "حجم الطلب أكبر من الحد المسموح." }, 413);
    }
  }

  let rawBody;
  try {
    rawBody = await readBodyWithinLimit(request);
  } catch (error) {
    if (error instanceof BodyTooLargeError) {
      return json({ error: "حجم الطلب أكبر من الحد المسموح." }, 413);
    }
    return json({ error: "تعذر قراءة الطلب." }, 400);
  }

  let body;
  try {
    body = JSON.parse(rawBody);
  } catch {
    return json({ error: "صيغة الطلب غير صحيحة." }, 400);
  }

  if (!body || !Array.isArray(body.messages) || body.messages.length === 0 || body.messages.length > MAX_MESSAGES) {
    return json({ error: "أرسل من رسالة واحدة إلى " + MAX_MESSAGES + " رسالة كحد أقصى." }, 400);
  }

  const messages = [];
  let totalChars = 0;
  for (let index = 0; index < body.messages.length; index += 1) {
    const item = body.messages[index];
    const expectedRole = index % 2 === 0 ? "user" : "assistant";
    if (!item || item.role !== expectedRole ||
        typeof item.content !== "string" || !item.content.trim() ||
        item.content.length > MAX_MESSAGE_CHARS) {
      return json({ error: "يجب أن تبدأ المحادثة برسالة مستخدم وأن تتناوب الرسائل بين المستخدم والمساعد، مع الالتزام بحد 4,000 حرف لكل رسالة." }, 400);
    }
    totalChars += item.content.length;
    if (totalChars > MAX_TOTAL_CHARS) {
      return json({ error: "إجمالي نص المحادثة يتجاوز الحد المسموح." }, 400);
    }
    // Browser history is untrusted: validate its shape, but never use client-supplied assistant text as model context.
    if (item.role === "user") {
      messages.push({ role: "user", content: item.content.trim() });
    }
  }

  if (messages[messages.length - 1].role !== "user") {
    return json({ error: "يجب أن تنتهي المحادثة برسالة من المستخدم." }, 400);
  }

  // Cloudflare supplies this header at the edge. Do not trust client-provided
  // X-Forwarded-For as a substitute when it is missing.
  const clientIp = request.headers.get("CF-Connecting-IP");
  if (!clientIp || clientIp.length > 64) {
    return json({ error: "تعذر التحقق من مصدر الاتصال." }, 503);
  }

  if (typeof env?.AI?.run !== "function") {
    return json({ error: "خدمة الذكاء الاصطناعي غير مفعّلة على الخادم بعد. يلزم إعداد AI binding في Cloudflare Pages." }, 503);
  }

  const turnstileSiteKey = typeof env?.TURNSTILE_SITE_KEY === "string"
    ? env.TURNSTILE_SITE_KEY.trim()
    : "";
  const turnstileSecret = typeof env?.TURNSTILE_SECRET_KEY === "string"
    ? env.TURNSTILE_SECRET_KEY.trim()
    : "";
  if (!turnstileSiteKey || !turnstileSecret) {
    return json({ error: "حماية المحادثة غير مكتملة على الخادم. يلزم إعداد Turnstile قبل تشغيلها." }, 503);
  }

  const turnstileToken = typeof body.turnstileToken === "string"
    ? body.turnstileToken.trim()
    : "";
  if (!turnstileToken || turnstileToken.length > MAX_TURNSTILE_TOKEN_CHARS) {
    return json({ error: "أكمل اختبار الحماية ثم أعد إرسال الرسالة." }, 403);
  }

  let turnstileResult;
  try {
    const verificationResponse = await fetch(TURNSTILE_VERIFY_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        secret: turnstileSecret,
        response: turnstileToken,
        remoteip: clientIp
      }),
      // Bound the external challenge check so a stalled upstream cannot hold
      // the request open indefinitely. Failure remains closed below.
      signal: AbortSignal.timeout(TURNSTILE_TIMEOUT_MS)
    });
    if (!verificationResponse.ok) {
      return json({ error: "تعذر التحقق من اختبار الحماية حالياً. حاول بعد قليل." }, 503);
    }
    turnstileResult = await verificationResponse.json();
  } catch {
    return json({ error: "تعذر الاتصال بخدمة التحقق من الحماية حالياً." }, 503);
  }

  const expectedHostname = new URL(request.url).hostname;
  if (turnstileResult?.success !== true ||
      turnstileResult?.hostname !== expectedHostname ||
      turnstileResult?.action !== "chat") {
    return json({ error: "لم ينجح اختبار الحماية أو انتهت صلاحيته. أعد الاختبار ثم حاول مجدداً." }, 403);
  }

  // Count only requests that passed the challenge. Invalid or expired
  // Turnstile tokens must not let an attacker exhaust a visitor's quota.
  const rate = consumeRateLimit(clientIp);
  if (!rate.allowed) {
    return json(
      { error: "تم تجاوز عدد الرسائل المسموح مؤقتاً. حاول بعد قليل." },
      429,
      { "Retry-After": String(rate.retryAfter) }
    );
  }

  try {
    const result = await env.AI.run(MODEL, {
      messages: [
        { role: "system", content: "أنت WISSAM AL-OMARI AI، مساعد عام متعدد الاستخدامات باللغة التي يفضلها المستخدم. ساعد في الإجابة عن الأسئلة والكتابة والتلخيص والتعليم والبرمجة والإبداع بوضوح واحترام. في الأمن السيبراني، اقتصر على الدفاع والتوعية والاختبارات داخل أنظمة يملكها المستخدم أو لديه تصريح صريح لاختبارها؛ لا تساعد على اختراق حسابات أو أجهزة أو تجاوز الحماية أو إخفاء نشاط غير مصرح به. لا تدّعِ الوصول إلى الإنترنت أو الحسابات أو الملفات أو تنفيذ إجراءات ما لم تتوفر أداة فعلية تؤكد ذلك. اذكر حدود معرفتك بصدق." },
        ...messages
      ],
      max_tokens: 600
    });
    const reply = result?.response ?? result?.output_text;
    if (typeof reply !== "string" || !reply.trim()) {
      return json({ error: "لم يُرجع نموذج الذكاء الاصطناعي إجابة." }, 502);
    }
    return json({ reply: reply.trim() });
  } catch {
    return json({ error: "تعذر تشغيل نموذج الذكاء الاصطناعي حالياً." }, 502);
  }
}

export async function onRequestOptions() {
  return new Response(null, {
    status: 204,
    headers: {
      "Allow": "GET, POST, OPTIONS",
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
      "Referrer-Policy": "no-referrer",
      "X-Frame-Options": "DENY"
    }
  });
}

async function readBodyWithinLimit(request) {
  if (!request.body) return "";
  const reader = request.body.getReader();
  const chunks = [];
  let total = 0;

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > MAX_REQUEST_BYTES) {
        await reader.cancel();
        throw new BodyTooLargeError();
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }

  const bytes = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
}

function consumeRateLimit(key, now = Date.now()) {
  const current = rateLimitBuckets.get(key);
  if (current && now - current.startedAt < RATE_WINDOW_MS) {
    if (current.count >= RATE_LIMIT) {
      return {
        allowed: false,
        retryAfter: Math.max(1, Math.ceil((current.startedAt + RATE_WINDOW_MS - now) / 1000))
      };
    }
    current.count += 1;
    return { allowed: true, retryAfter: 0 };
  }

  if (rateLimitBuckets.size >= MAX_RATE_LIMIT_KEYS) {
    for (const [bucketKey, bucket] of rateLimitBuckets) {
      if (now - bucket.startedAt >= RATE_WINDOW_MS) rateLimitBuckets.delete(bucketKey);
    }
    if (rateLimitBuckets.size >= MAX_RATE_LIMIT_KEYS) {
      return { allowed: false, retryAfter: 60 };
    }
  }

  rateLimitBuckets.set(key, { startedAt: now, count: 1 });
  return { allowed: true, retryAfter: 0 };
}

class BodyTooLargeError extends Error {}

function json(data, status = 200, extraHeaders = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
      "Referrer-Policy": "no-referrer",
      "X-Frame-Options": "DENY",
      ...extraHeaders
    }
  });
}
