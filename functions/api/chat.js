const MODEL = "@cf/meta/llama-3.1-8b-instruct";

export async function onRequestPost({ request, env }) {
  if (!env.AI || typeof env.AI.run !== "function") {
    return json({ error: "خدمة الذكاء الاصطناعي غير مفعّلة على الخادم بعد. فعّل AI binding في إعدادات Cloudflare Pages." }, 503);
  }

  let body;
  try {
    body = await request.json();
  } catch {
    return json({ error: "صيغة الطلب غير صحيحة." }, 400);
  }

  if (!Array.isArray(body.messages) || body.messages.length === 0 || body.messages.length > 12) {
    return json({ error: "أرسل من رسالة واحدة إلى 12 رسالة كحد أقصى." }, 400);
  }

  const messages = [];
  for (const item of body.messages) {
    if (!item || !["user", "assistant"].includes(item.role) ||
        typeof item.content !== "string" || !item.content.trim() ||
        item.content.length > 4000) {
      return json({ error: "توجد رسالة غير صالحة أو تتجاوز الحد المسموح." }, 400);
    }
    messages.push({ role: item.role, content: item.content.trim() });
  }

  try {
    const result = await env.AI.run(MODEL, {
      messages: [
        { role: "system", content: "أنت WISSAM AL-OMARI AI، مساعد عربي ودود ودقيق. أجب بوضوح واحترام، وصرّح عندما لا تعرف." },
        ...messages
      ],
      max_tokens: 900
    });
    const reply = result?.response || result?.output_text;
    if (typeof reply !== "string" || !reply.trim()) {
      return json({ error: "لم يُرجع نموذج الذكاء الاصطناعي إجابة." }, 502);
    }
    return json({ reply });
  } catch (error) {
    return json({ error: "تعذر تشغيل نموذج الذكاء الاصطناعي حالياً." }, 502);
  }
}

export async function onRequestOptions() {
  return new Response(null, { status: 204, headers: corsHeaders() });
}

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8", ...corsHeaders() }
  });
}

function corsHeaders() {
  return { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Methods": "POST, OPTIONS", "Access-Control-Allow-Headers": "Content-Type" };
}
