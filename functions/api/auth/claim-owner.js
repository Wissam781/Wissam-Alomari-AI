import { json, readJson, validOrigin, currentUser, audit } from "../../_lib/auth.js";

export async function onRequestPost({ request, env }) {
  if (!env.DB || !env.OWNER_BOOTSTRAP_TOKEN) return json({ error: "إعداد تهيئة المالك غير متاح." }, 503);
  if (!validOrigin(request)) return json({ error: "مصدر الطلب غير مسموح." }, 403);
  const user = await currentUser(request, env);
  if (!user) return json({ error: "سجل الدخول أولاً." }, 401);
  const parsed = await readJson(request);
  if (parsed.error) return json({ error: parsed.error }, parsed.status);
  const token = parsed.value?.token;
  if (typeof token !== "string" || token.length < 32 || token !== env.OWNER_BOOTSTRAP_TOKEN) {
    return json({ error: "رمز التهيئة غير صحيح." }, 403);
  }

  const existing = await env.DB.prepare("SELECT id FROM users WHERE role = 'owner' LIMIT 1").first();
  if (existing) return json({ error: "تم تهيئة مالك المنصة مسبقاً." }, 409);

  try {
    const result = await env.DB.prepare(
      "UPDATE users SET role = 'owner', updated_at = ? WHERE id = ? AND status = 'active' AND role = 'member'"
    ).bind(new Date().toISOString(), user.id).run();
    if (!result.meta?.changes) return json({ error: "تعذر تهيئة هذا الحساب كمالك." }, 409);
  } catch {
    // The unique partial index is the final authority if two bootstrap calls race.
    return json({ error: "تم تهيئة مالك المنصة مسبقاً." }, 409);
  }

  await audit(env.DB, user.id, "owner.bootstrap", user.id);
  return json({ success: true, message: "تم تهيئة حساب المالك." });
}
