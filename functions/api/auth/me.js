import { json, currentUser } from "../../_lib/auth.js";
export async function onRequestGet({ request, env }) {
  if (!env.DB) return json({ error: "قاعدة البيانات غير مربوطة بعد." }, 503);
  const user = await currentUser(request, env);
  if (!user) return json({ user: null }, 200);
  return json({ user: { id: user.id, email: user.email, displayName: user.display_name, role: user.role } });
}
