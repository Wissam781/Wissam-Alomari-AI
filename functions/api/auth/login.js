import { json, readJson, validOrigin, verifyPassword, sha256, createSession, sessionCookie, hitLimit } from "../../_lib/auth.js";

export async function onRequestPost({ request, env }) {
  if (!env.DB) return json({ error: "قاعدة البيانات غير مربوطة بعد." }, 503);
  if (!validOrigin(request)) return json({ error: "مصدر الطلب غير مسموح." }, 403);
  const parsed = await readJson(request);
  if (parsed.error) return json({ error: parsed.error }, parsed.status);
  const email = typeof parsed.value?.email === "string" ? parsed.value.email.trim().toLowerCase() : "";
  const password = parsed.value?.password;
  if (!email || typeof password !== "string" || password.length > 128) return json({ error: "تحقق من البريد وكلمة المرور." }, 400);
  const ip = request.headers.get("cf-connecting-ip") || "unknown";
  const key = "login:" + ip + ":" + await sha256(email);
  if (!(await hitLimit(env.DB, key, 8, 900))) return json({ error: "محاولات كثيرة. انتظر 15 دقيقة ثم حاول مجدداً." }, 429);
  const user = await env.DB.prepare("SELECT id, email, display_name, password_hash, password_salt, role, status FROM users WHERE email = ? LIMIT 1").bind(email).first();
  const valid = user && await verifyPassword(password, user.password_salt, user.password_hash);
  if (!valid || user.status !== "active") return json({ error: "بيانات الدخول غير صحيحة أو الحساب موقوف." }, 401);
  const token = await createSession(env.DB, user.id);
  return json({ user: { id: user.id, email: user.email, displayName: user.display_name, role: user.role } }, 200, { "set-cookie": sessionCookie(token) });
}
