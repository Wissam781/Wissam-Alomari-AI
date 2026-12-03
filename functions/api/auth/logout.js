import { json, validOrigin, cookieValue, sha256, clearSessionCookie } from "../../_lib/auth.js";
export async function onRequestPost({ request, env }) {
  if (!validOrigin(request)) return json({ error: "مصدر الطلب غير مسموح." }, 403);
  const token = cookieValue(request);
  if (token && env.DB) await env.DB.prepare("DELETE FROM sessions WHERE token_hash = ?").bind(await sha256(token)).run();
  return json({ success: true }, 200, { "set-cookie": clearSessionCookie() });
}
