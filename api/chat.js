const MAX_MESSAGES = 12;
const MAX_MESSAGE_CHARS = 4000;
const MAX_TOTAL_CHARS = 16000;
const MAX_TURNSTILE_TOKEN_CHARS = 2048;
const RATE_LIMIT = 5;
const RATE_WINDOW_MS = 60_000;
const rateBuckets = new Map();

export const config = {
  api: { bodyParser: { sizeLimit: "72kb" } }
};

export default async function handler(req, res) {
  const origin = req.headers.origin || "";
  const allowedOrigin = (process.env.ALLOWED_ORIGIN || "").replace(/\/$/, "");

  res.setHeader("Cache-Control", "no-store");
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Referrer-Policy", "no-referrer");
  res.setHeader("X-Frame-Options", "DENY");
  res.setHeader("Vary", "Origin");

  if (!allowedOrigin || origin !== allowedOrigin) {
    return send(res, 403, { error: "مصدر الطلب غير مسموح." });
  }
  res.setHeader("Access-Control-Allow-Origin", allowedOrigin);
  res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");

  if (req.method === "OPTIONS") return res.status(204).end();
  if (req.method === "GET") {
    const enabled = process.env.CHAT_ENABLED === "true";
    const ready = enabled &&
      Boolean(process.env.OPENAI_API_KEY) &&
      Boolean(process.env.OPENAI_MODEL) &&
      Boolean(process.env.TURNSTILE_SITE_KEY) &&
      Boolean(process.env.TURNSTILE_SECRET_KEY);
    return send(res, 200, {
      status: !enabled ? "disabled" : ready ? "configured" : "needs_configuration",
      chatEnabled: enabled && ready,
      turnstileSiteKey: enabled && ready ? process.env.TURNSTILE_SITE_KEY : null
    });
  }
  if (req.method !== "POST") {
    res.setHeader("Allow", "GET, POST, OPTIONS");
    return send(res, 405, { error: "طريقة الطلب غير مدعومة." });
  }

  if (process.env.CHAT_ENABLED !== "true") {
    return send(res, 503, { error: "المحادثة الذكية مغلقة حالياً." });
  }
  if (!process.env.OPENAI_API_KEY || !process.env.OPENAI_MODEL ||
      !process.env.TURNSTILE_SITE_KEY || !process.env.TURNSTILE_SECRET_KEY) {
    return send(res, 503, { error: "إعداد خدمة المحادثة غير مكتمل." });
  }
  if (!req.headers["content-type"]?.toLowerCase().startsWith("application/json")) {
    return send(res, 415, { error: "يجب إرسال الطلب بصيغة JSON." });
  }

  const body = req.body;
  if (!body || !Array.isArray(body.messages) || body.messages.length < 1 ||
      body.messages.length > MAX_MESSAGES) {
    return send(res, 400, { error: "عدد الرسائل غير صالح." });
  }

  const messages = [];
  let totalChars = 0;
  for (let i = 0; i < body.messages.length; i += 1) {
    const item = body.messages[i];
    const expectedRole = i % 2 === 0 ? "user" : "assistant";
    if (!item || item.role !== expectedRole || typeof item.content !== "string" ||
        !item.content.trim() || item.content.length > MAX_MESSAGE_CHARS) {
      return send(res, 400, { error: "تسلسل الرسائل أو طولها غير صالح." });
    }
    totalChars += item.content.length;
    if (totalChars > MAX_TOTAL_CHARS) {
      return send(res, 400, { error: "إجمالي نص المحادثة يتجاوز الحد المسموح." });
    }
    // Treat browser-supplied assistant history as untrusted and send only user messages.
    if (item.role === "user") messages.push({ role: "user", content: item.content.trim() });
  }

  const token = typeof body.turnstileToken === "string" ? body.turnstileToken.trim() : "";
  if (!token || token.length > MAX_TURNSTILE_TOKEN_CHARS) {
    return send(res, 403, { error: "أكمل اختبار الحماية ثم أعد المحاولة." });
  }

  const clientIp = String(req.headers["x-vercel-forwarded-for"] ||
    req.headers["x-real-ip"] || req.headers["x-forwarded-for"] || "").split(",")[0].trim();
  if (!clientIp || clientIp.length > 64) {
    return send(res, 503, { error: "تعذر التحقق من مصدر الاتصال." });
  }

  try {
    const verify = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        secret: process.env.TURNSTILE_SECRET_KEY,
        response: token,
        remoteip: clientIp
      }),
      signal: AbortSignal.timeout(8000)
    });
    if (!verify.ok) return send(res, 503, { error: "تعذر التحقق من الحماية حالياً." });
    const verdict = await verify.json();
    const expectedHost = new URL(allowedOrigin).hostname;
    if (verdict?.success !== true || verdict?.hostname !== expectedHost ||
        verdict?.action !== "chat") {
      return send(res, 403, { error: "لم ينجح اختبار الحماية. أعد الاختبار." });
    }
  } catch {
    return send(res, 503, { error: "خدمة التحقق من الحماية غير متاحة حالياً." });
  }

  const rate = consumeRate(clientIp);
  if (!rate.allowed) {
    res.setHeader("Retry-After", String(rate.retryAfter));
    return send(res, 429, { error: "تجاوزت الحد المؤقت للرسائل. حاول لاحقاً." });
  }

  try {
    const upstream = await fetch("https://api.openai.com/v1/responses", {
      method: "POST",
      headers: {
        "Authorization": "Bearer " + process.env.OPENAI_API_KEY,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        model: process.env.OPENAI_MODEL,
        instructions: "أنت WISSAM AL-OMARI AI، مساعد عام متعدد الاستخدامات. أجب بلغة المستخدم بوضوح واحترام. في الأمن السيبراني، اقتصر على الدفاع والتوعية والاختبارات المصرح بها. لا تدّعِ الوصول إلى حسابات أو ملفات أو تنفيذ إجراءات دون أداة فعلية تؤكد ذلك.",
        input: messages,
        max_output_tokens: 600
      }),
      signal: AbortSignal.timeout(30_000)
    });
    if (!upstream.ok) return send(res, 502, { error: "تعذر تشغيل خدمة الذكاء الاصطناعي حالياً." });
    const data = await upstream.json();
    const reply = typeof data.output_text === "string" ? data.output_text.trim() : "";
    if (!reply) return send(res, 502, { error: "لم يصل رد مفهوم من خدمة الذكاء الاصطناعي." });
    return send(res, 200, { reply });
  } catch {
    return send(res, 502, { error: "تعذر الاتصال بخدمة الذكاء الاصطناعي حالياً." });
  }
}

function consumeRate(key, now = Date.now()) {
  const bucket = rateBuckets.get(key);
  if (bucket && now - bucket.startedAt < RATE_WINDOW_MS) {
    if (bucket.count >= RATE_LIMIT) {
      return { allowed: false, retryAfter: Math.max(1, Math.ceil((bucket.startedAt + RATE_WINDOW_MS - now) / 1000)) };
    }
    bucket.count += 1;
    return { allowed: true, retryAfter: 0 };
  }
  if (rateBuckets.size > 2000) {
    for (const [ip, item] of rateBuckets) {
      if (now - item.startedAt >= RATE_WINDOW_MS) rateBuckets.delete(ip);
    }
  }
  rateBuckets.set(key, { startedAt: now, count: 1 });
  return { allowed: true, retryAfter: 0 };
}

function send(res, status, data) {
  return res.status(status).json(data);
}
