import { json, readJson, validOrigin, currentUser, randomToken } from "../../_lib/auth.js";

export async function onRequestPost({ request, env }) {
  if (!env.DB) return json({ error: "قاعدة البيانات غير مربوطة بعد." }, 503);
  if (!validOrigin(request)) return json({ error: "مصدر الطلب غير مسموح." }, 403);
  const user = await currentUser(request, env);
  if (!user) return json({ error: "سجل الدخول أولاً." }, 401);
  const parsed = await readJson(request, 4096);
  if (parsed.error) return json({ error: parsed.error }, parsed.status);
  const { targetType, targetId, reason } = parsed.value || {};
  if (!["user", "post", "comment", "message", "room"].includes(targetType) || typeof targetId !== "string" || !targetId || targetId.length > 64) return json({ error: "بيانات البلاغ غير صالحة." }, 400);
  const cleanReason = typeof reason === "string" ? reason.trim() : "";
  if (cleanReason.length < 3 || cleanReason.length > 1000) return json({ error: "اكتب سبباً بين 3 و1000 حرف." }, 400);
  const id = randomToken(16);
  await env.DB.prepare("INSERT INTO social_reports (id, reporter_id, target_type, target_id, reason, status, created_at) VALUES (?, ?, ?, ?, ?, 'open', ?)")
    .bind(id, user.id, targetType, targetId, cleanReason, new Date().toISOString()).run();
  return json({ success: true, reportId: id }, 201);
}
