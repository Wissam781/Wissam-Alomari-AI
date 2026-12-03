import { json, currentUser } from "../../_lib/auth.js";
export async function onRequestGet({ request, env }) {
  if (!env.DB) return json({ error: "قاعدة البيانات غير مربوطة بعد." }, 503);
  const user = await currentUser(request, env);
  if (!user) return json({ error: "سجل الدخول لعرض رصيد النقاط." }, 401);
  const row = await env.DB.prepare("SELECT COALESCE(SUM(amount), 0) AS balance FROM points_ledger WHERE user_id = ?").bind(user.id).first();
  return json({ balance: row?.balance || 0, unit: "points" });
}
