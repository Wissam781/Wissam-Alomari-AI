import { json, readJson, validOrigin, currentUser, randomToken } from "../../_lib/auth.js";

export async function onRequestGet({ request, env }) {
  if (!env.DB) return json({ error: "قاعدة البيانات غير مربوطة بعد." }, 503);
  const url = new URL(request.url);
  const cursor = url.searchParams.get("before");
  const limit = Math.min(50, Math.max(1, Number(url.searchParams.get("limit")) || 20));
  let query = "SELECT p.id, p.body, p.created_at, u.id AS author_id, u.display_name AS author_name FROM social_posts p JOIN users u ON u.id = p.author_id WHERE p.status = 'published' AND p.visibility = 'public' AND u.status = 'active'";
  const params = [];
  if (cursor) { query += " AND p.created_at < ?"; params.push(cursor); }
  query += " ORDER BY p.created_at DESC LIMIT ?";
  params.push(limit);
  const result = await env.DB.prepare(query).bind(...params).all();
  return json({ posts: result.results || [] });
}

export async function onRequestPost({ request, env }) {
  if (!env.DB) return json({ error: "قاعدة البيانات غير مربوطة بعد." }, 503);
  if (!validOrigin(request)) return json({ error: "مصدر الطلب غير مسموح." }, 403);
  const user = await currentUser(request, env);
  if (!user) return json({ error: "سجل الدخول لنشر مشاركة." }, 401);
  const parsed = await readJson(request, 16000);
  if (parsed.error) return json({ error: parsed.error }, parsed.status);
  const body = typeof parsed.value?.body === "string" ? parsed.value.body.trim() : "";
  if (!body || body.length > 5000) return json({ error: "المشاركة يجب أن تكون بين حرف واحد و5000 حرف." }, 400);
  const id = randomToken(16), now = new Date().toISOString();
  await env.DB.prepare("INSERT INTO social_posts (id, author_id, body, visibility, status, created_at, updated_at) VALUES (?, ?, ?, 'public', 'published', ?, ?)")
    .bind(id, user.id, body, now, now).run();
  return json({ post: { id, body, created_at: now, author_id: user.id, author_name: user.display_name } }, 201);
}
