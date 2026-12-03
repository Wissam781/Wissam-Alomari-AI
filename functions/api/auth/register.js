import { json, readJson, validOrigin, hashPassword, randomToken, createSession, sessionCookie, hitLimit } from "../../_lib/auth.js";

export async function onRequestPost({ request, env }) {
  if (!env.DB) return json({ error: "قاعدة البيانات غير مربوطة بعد." }, 503);
  if (!validOrigin(request)) return json({ error: "مصدر الطلب غير مسموح." }, 403);
  const ip = request.headers.get("cf-connecting-ip") || "unknown";
  if (!(await hitLimit(env.DB, "register:" + ip, 5, 3600))) return json({ error: "تجاوزت عدد محاولات التسجيل. حاول لاحقاً." }, 429);
  const parsed = await readJson(request);
  if (parsed.error) return json({ error: parsed.error }, parsed.status);
  const { email, password, displayName } = parsed.value || {};
  const normalizedEmail = typeof email === "string" ? email.trim().toLowerCase() : "";
  const name = typeof displayName === "string" ? displayName.trim() : "";
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail) || normalizedEmail.length > 254) return json({ error: "أدخل بريداً إلكترونياً صحيحاً." }, 400);
  if (name.length < 2 || name.length > 50) return json({ error: "الاسم يجب أن يكون بين حرفين و50 حرفاً." }, 400);
  if (typeof password !== "string" || password.length < 12 || password.length > 128) return json({ error: "كلمة المرور يجب أن تكون 12 حرفاً على الأقل." }, 400);
  const { salt, hash } = await hashPassword(password);
  const id = randomToken(16);
  const now = new Date().toISOString();
  try {
    await env.DB.prepare("INSERT INTO users (id, email, display_name, password_hash, password_salt, role, status, created_at, updated_at) VALUES (?, ?, ?, ?, ?, 'member', 'active', ?, ?)")
      .bind(id, normalizedEmail, name, hash, salt, now, now).run();
  } catch {
    return json({ error: "تعذر إنشاء الحساب. قد يكون البريد مسجلاً بالفعل." }, 409);
  }
  const token = await createSession(env.DB, id);
  return json({ user: { id, email: normalizedEmail, displayName: name, role: "member" } }, 201, { "set-cookie": sessionCookie(token) });
}
