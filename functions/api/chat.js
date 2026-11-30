const MODEL = "@cf/meta/llama-3.1-8b-instruct";
const MAX_BODY_CHARS = 24000;
const MAX_MESSAGES = 12;
const MAX_MESSAGE_CHARS = 4000;

export async function onRequestPost({ request, env }) {
  if (!env.AI || typeof env.AI.run !== "function") {
    return json({ error: "خدمة الذكاء الاصطناعي غير مفعّلة على الخادم. فعّل Workers AI binding باسم AI في Cloudflare Pages." }, 503);
  }
  if (!(request.headers.get("content-type") || "").toLowerCase().includes("application/json")) {
    return json({ error: "يجب إرسال الطلب بصيغة JSON." }, 415);
  }

  let raw;
  try {
    raw = await request.text();
    if (raw.length > MAX_BODY_CHARS) return json({ error: "حجم الطلب أكبر من الحد المسموح." }, 413);
  } catch {
    return json({ error: "تعذرت قراءة الطلب." }, 400);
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

  try {
    const result = await env.AI.run(MODEL, {
      messages: [
        {
          role: "system",
          content: "أنت المساعد الذكي لمنصة WISSAM AL-OMARI AI. أجب بلغة المستخدم بوضوح وصدق. لا تدّع تنفيذ إجراءات أو الوصول إلى بيانات غير متاحة. في الأمن السيبراني التزم بالتعليم الدفاعي والاختبارات المصرح بها فقط."
        },
        ...messages
      ],
      max_tokens: 800
    });
    const reply = result?.response || result?.output_text;
    if (typeof reply !== "string" || !reply.trim()) {
      return json({ error: "لم يُرجع نموذج الذكاء الاصطناعي إجابة صالحة." }, 502);
    }
    return json({ reply: reply.trim(), model: MODEL });
  } catch (error) {
    console.error("Workers AI error:", error?.message || "unknown");
    return json({ error: "تعذر تشغيل نموذج الذكاء الاصطناعي حالياً. تحقق من إعداد الخدمة وحصتها." }, 502);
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
