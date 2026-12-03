import { json, readJson, validOrigin, currentUser } from "../../_lib/auth.js";
export async function onRequestPost({ request, env }) {
  if (!env.DB) return json({ error: "قاعدة البيانات غير مربوطة بعد." }, 503);
  if (!validOrigin(request)) return json({ error: "مصدر الطلب غير مسموح." }, 403);
  const user = await currentUser(request, env);
  if (!user) return json({ error: "سجل الدخول أولاً." }, 401);
  const parsed = await readJson(request);
  if (parsed.error) return json({ error: parsed.error }, parsed.status);
  const { userId, action } = parsed.value || {};
  if (typeof userId !== "string" || userId === user.id || !["follow", "unfollow"].includes(action)) return json({ error: "الطلب غير صالح." }, 400);
  const target = await env.DB.prepare("SELECT id FROM users WHERE id = ? AND status = 'active'").bind(userId).first();
  if (!target) return json({ error: "الحساب غير موجود." }, 404);
  if (action === "follow") {
    await env.DB.prepare("INSERT OR IGNORE INTO social_follows (follower_id, followed_id, created_at) VALUES (?, ?, ?)")
      .bind(user.id, userId, new Date().toISOString()).run();
  } else {
    await env.DB.prepare("DELETE FROM social_follows WHERE follower_id = ? AND followed_id = ?").bind(user.id, userId).run();
  }
  return json({ success: true, following: action === "follow" });
}
