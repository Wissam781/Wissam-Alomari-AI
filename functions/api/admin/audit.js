import { json, currentUser } from "../../_lib/auth.js";
export async function onRequestGet({ request, env }) {
  if (!env.DB) return json({ error: "قاعدة البيانات غير مربوطة بعد." }, 503);
  const actor = await currentUser(request, env);
  if (!actor || actor.role !== "owner") return json({ error: "هذه الخدمة متاحة لمالك المنصة فقط." }, 403);
  const result = await env.DB.prepare("SELECT id, actor_user_id, action, target_user_id, details, created_at FROM audit_logs ORDER BY created_at DESC LIMIT 100").all();
  return json({ entries: result.results || [] });
}
