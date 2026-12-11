import { json, readJson, validOrigin, currentUser } from "../../_lib/auth.js";

export async function onRequestPost({ request, env }) {
  if (!env.DB) return json({ error: "قاعدة البيانات غير مربوطة بعد." }, 503);
  if (!validOrigin(request)) return json({ error: "مصدر الطلب غير مسموح." }, 403);
  const user = await currentUser(request, env);
  if (!user) return json({ error: "سجل الدخول أولاً." }, 401);
  const parsed = await readJson(request, 1024);
  if (parsed.error) return json({ error: parsed.error }, parsed.status);
  const language = parsed.value?.language;
  if (!["ar", "en"].includes(language)) return json({ error: "اللغة غير مدعومة." }, 400);
  await env.DB.prepare("UPDATE users SET preferred_language = ?, updated_at = ? WHERE id = ?")
    .bind(language, new Date().toISOString(), user.id).run();
  return json({ success: true, preferredLanguage: language });
}
