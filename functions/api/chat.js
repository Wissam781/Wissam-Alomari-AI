const MODEL = "gpt-6-luna";
const MAX_BODY_BYTES = 24000;
const MAX_MESSAGES = 12;
const MAX_MESSAGE_CHARS = 4000;
const SYSTEM_INSTRUCTIONS = "أنت المساعد الذكي لمنصة WISSAM AL-OMARI AI. أجب بلغة المستخدم بوضوح وصدق. لا تدّع تنفيذ إجراءات أو الوصول إلى بيانات غير متاحة. في الأمن السيبراني التزم بالتعليم الدفاعي والاختبارات المصرح بها فقط.";

export async function onRequestPost({ request, env }) {
  // Keep paid API calls disabled until the owner explicitly enables them after setting a budget.
  if (env.OPENAI_ENABLED !== "true") {
    return json({ error: "تم تجهيز ربط OpenAI، لكن التشغيل متوقف لحماية الرصيد حتى يفعّل مالك المنصة الخدمة ويحدد ميزانية الاستخدام." }, 503);
  }
  if (!env.OPENAI_API_KEY) {
    return json({ error: "مفتاح OpenAI غير مضبوط في أسرار Cloudflare." }, 503);
  }
  if (!(request.headers.get("content-type") || "").toLowerCase().includes("application/json")) {
    return json({ error: "يجب إرسال الطلب بصيغة JSON." }, 415);
  }

  // Reject oversized requests before buffering them, then enforce the same limit while streaming.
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
    raw = new TextDecoder().decode(bytes);
  } catch {
    return json({ error: "تعذرت قراءة الطلب." }, 400);
  }

  let body;
  try { body = JSON.parse(raw); }
  catch { return json({ error: "صيغة الطلب غير صحيحة." }, 400); }

  if (!Array.isArray(body.messages) || body.messages.length < 1 || body.messages.length > MAX_MESSAGES) {
    return json({ error: "أرسل من رسالة واحدة إلى 12 رسالة كحد أقصى." }, 400);
  }

  const input = [];
  for (const item of body.messages) {
    if (!item || !["user", "assistant"].includes(item.role) ||
        typeof item.content !== "string" || !item.content.trim() ||
        item.content.length > MAX_MESSAGE_CHARS) {
      return json({ error: "توجد رسالة غير صالحة أو تتجاوز 4000 حرف." }, 400);
    }
    input.push({ role: item.role, content: item.content.trim() });
  }
  if (input[input.length - 1].role !== "user") {
    return json({ error: "يجب أن تكون آخر رسالة من المستخدم." }, 400);
  }

  try {
    const upstream = await fetch("https://api.openai.com/v1/responses", {
      method: "POST",
      headers: {
        "Authorization": `Bearer ${env.OPENAI_API_KEY}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        model: MODEL,
        instructions: SYSTEM_INSTRUCTIONS,
        input,
        max_output_tokens: 800,
        store: false
      })
    });

    const result = await upstream.json().catch(() => ({}));
    if (!upstream.ok) {
      console.error("OpenAI API error:", upstream.status, result?.error?.code || "unknown");
      return json({ error: "تعذر على OpenAI معالجة الطلب حالياً. تحقق من إعدادات API والرصيد وحدود الاستخدام." }, upstream.status === 429 ? 429 : 502);
    }

    const reply = typeof result.output_text === "string"
      ? result.output_text
      : (result.output || [])
          .filter(item => item.type === "message")
          .flatMap(item => item.content || [])
          .filter(item => item.type === "output_text")
          .map(item => item.text || "")
          .join("");

    if (!reply.trim()) {
      return json({ error: "لم يُرجع نموذج الذكاء الاصطناعي إجابة نصية." }, 502);
    }
    return json({ reply: reply.trim(), model: MODEL });
  } catch (error) {
    console.error("OpenAI request failed:", error?.message || "unknown");
    return json({ error: "تعذر الاتصال بخدمة الذكاء الاصطناعي حالياً." }, 502);
  }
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
