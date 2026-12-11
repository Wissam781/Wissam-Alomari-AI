import { json, readJson, validOrigin, currentUser, audit, randomToken } from "../../_lib/auth.js";

export async function onRequestGet({ request, env }) {
  if (!env.DB) return json({ error: "قاعدة البيانات غير مربوطة بعد." }, 503);
  const actor = await currentUser(request, env);
  if (!actor || actor.role !== "owner") return json({ error: "هذه الخدمة متاحة لمالك المنصة فقط." }, 403);
  const [result, count] = await Promise.all([
    env.DB.prepare("SELECT id, email, display_name, role, status, created_at FROM users ORDER BY created_at DESC LIMIT 100").all(),
    env.DB.prepare("SELECT COUNT(*) AS total FROM users").first()
  ]);
  return json({ users: result.results || [], totalCount: count?.total || 0 });
}

export async function onRequestPatch({ request, env }) {
  if (!env.DB) return json({ error: "قاعدة البيانات غير مربوطة بعد." }, 503);
  if (!validOrigin(request)) return json({ error: "مصدر الطلب غير مسموح." }, 403);
  const actor = await currentUser(request, env);
  if (!actor || actor.role !== "owner") return json({ error: "هذه الخدمة متاحة لمالك المنصة فقط." }, 403);
  const parsed = await readJson(request);
  if (parsed.error) return json({ error: parsed.error }, parsed.status);
  const { userId, status, role } = parsed.value || {};
  if (typeof userId !== "string" || userId.length > 64 || userId === actor.id) return json({ error: "معرّف الحساب غير صالح." }, 400);
  if (status !== undefined && !["active", "suspended"].includes(status)) return json({ error: "حالة الحساب غير صالحة." }, 400);
  if (role !== undefined && !["member", "moderator"].includes(role)) return json({ error: "الدور المطلوب غير صالح. لا يمكن منح دور المالك من هذه الواجهة." }, 400);
  const target = await env.DB.prepare("SELECT id FROM users WHERE id = ?").bind(userId).first();
  if (!target) return json({ error: "الحساب غير موجود." }, 404);
  const now = new Date().toISOString();
  if (status !== undefined) {
    await env.DB.prepare("UPDATE users SET status = ?, updated_at = ? WHERE id = ?").bind(status, now, userId).run();
    if (status === "suspended") await env.DB.prepare("DELETE FROM sessions WHERE user_id = ?").bind(userId).run();
  }
  if (role !== undefined) await env.DB.prepare("UPDATE users SET role = ?, updated_at = ? WHERE id = ? AND role != 'owner'").bind(role, now, userId).run();
  await audit(env.DB, actor.id, "user.update", userId, { status: status ?? null, role: role ?? null });
  return json({ success: true });
}
