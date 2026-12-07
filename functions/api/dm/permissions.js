import { json, readJson, validOrigin, currentUser } from "../../_lib/auth.js";
export async function onRequestPost({ request, env }) {
  if (!env.DB) return json({ error: "قاعدة البيانات غير مربوطة بعد." }, 503);
  if (!validOrigin(request)) return json({ error: "مصدر الطلب غير مسموح." }, 403);
  const user = await currentUser(request, env);
  if (!user) return json({ error: "سجل الدخول أولاً." }, 401);
  const parsed = await readJson(request);
  if (parsed.error) return json({ error: parsed.error }, parsed.status);
  const { targetUserId, action } = parsed.value || {};
  if (typeof targetUserId !== "string" || targetUserId === user.id || !["request", "accept", "reject", "block"].includes(action)) return json({ error: "الطلب غير صالح." }, 400);
  const target = await env.DB.prepare("SELECT id FROM users WHERE id = ? AND status = 'active'").bind(targetUserId).first();
  if (!target) return json({ error: "الحساب غير موجود." }, 404);
  const now = new Date().toISOString();
  if (action === "request") {
    await env.DB.prepare("INSERT INTO dm_permissions (requester_id, recipient_id, status, created_at, updated_at) VALUES (?, ?, 'pending', ?, ?) ON CONFLICT(requester_id, recipient_id) DO UPDATE SET status = 'pending', updated_at = excluded.updated_at WHERE status IN ('rejected')")
      .bind(user.id, targetUserId, now, now).run();
  } else if (action === "block") {
    // Store the block in the actor's own direction. This revokes any previous
    // acceptance and prevents a later request from overwriting the blocked row.
    await env.DB.prepare("INSERT INTO dm_permissions (requester_id, recipient_id, status, created_at, updated_at) VALUES (?, ?, 'blocked', ?, ?) ON CONFLICT(requester_id, recipient_id) DO UPDATE SET status = 'blocked', updated_at = excluded.updated_at")
      .bind(user.id, targetUserId, now, now).run();
  } else {
    const status = action === "accept" ? "accepted" : "rejected";
    const result = await env.DB.prepare("UPDATE dm_permissions SET status = ?, updated_at = ? WHERE requester_id = ? AND recipient_id = ? AND status = 'pending'")
      .bind(status, now, targetUserId, user.id).run();
    if (!result.meta?.changes) return json({ error: "لا يوجد طلب معلّق من هذا الحساب." }, 404);
  }
  return json({ success: true, status: action === "request" ? "pending" : action === "accept" ? "accepted" : action === "reject" ? "rejected" : "blocked" });
}
