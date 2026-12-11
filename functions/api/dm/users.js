import { json, currentUser, hitLimit } from "../../_lib/auth.js";

export async function onRequestGet({ request, env }) {
  if (!env.DB) return json({ error: "قاعدة البيانات غير مربوطة بعد." }, 503);
  const user = await currentUser(request, env);
  if (!user) return json({ error: "سجل الدخول أولاً." }, 401);
  const url = new URL(request.url);
  const query = (url.searchParams.get("q") || "").trim().slice(0, 60);
  if (query.length < 2) return json({ users: [] });
  if (!(await hitLimit(env.DB, "dm-search:" + user.id, 30, 900))) {
    return json({ error: "وصلت إلى حد البحث المؤقت. حاول لاحقاً." }, 429);
  }
  const pattern = "%" + query.replace(/[\\%_]/g, "\\$&") + "%";
  const result = await env.DB.prepare(`SELECT id, display_name FROM users
    WHERE status = 'active' AND id != ? AND (display_name LIKE ? ESCAPE '\\' OR id LIKE ? ESCAPE '\\')
    ORDER BY display_name COLLATE NOCASE LIMIT 10`).bind(user.id, pattern, pattern).all();
  return json({ users: result.results || [] });
}
