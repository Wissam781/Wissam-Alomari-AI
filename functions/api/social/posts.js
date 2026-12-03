import { json, readJson, validOrigin, currentUser, randomToken } from "../../_lib/auth.js";

export async function onRequestGet({ request, env }) {
  if (!env.DB) return json({ error: "قاعدة البيانات غير مربوطة بعد." }, 503);
  const user = await currentUser(request, env);
  const viewerId = user?.id || "";
  const result = await env.DB.prepare(`SELECT p.id, p.author_id, u.display_name, p.body, p.visibility, p.created_at,
    (SELECT COUNT(*) FROM social_post_reactions r WHERE r.post_id = p.id) AS reactions,
    (SELECT COUNT(*) FROM social_comments c WHERE c.post_id = p.id AND c.status = 'published') AS comments
    FROM social_posts p JOIN users u ON u.id = p.author_id
    WHERE p.status = 'published' AND (
      p.visibility = 'public' OR p.author_id = ? OR
      (p.visibility = 'followers' AND EXISTS (
        SELECT 1 FROM social_follows f WHERE f.follower_id = ? AND f.followed_id = p.author_id
      ))
    )
    ORDER BY p.created_at DESC LIMIT 50`).bind(viewerId, viewerId).all();
  return json({ posts: result.results || [] });
}

export async function onRequestPost({ request, env }) {
  if (!env.DB) return json({ error: "قاعدة البيانات غير مربوطة بعد." }, 503);
  if (!validOrigin(request)) return json({ error: "مصدر الطلب غير مسموح." }, 403);
  const user = await currentUser(request, env);
  if (!user) return json({ error: "سجل الدخول لنشر منشور." }, 401);
  const parsed = await readJson(request);
  if (parsed.error) return json({ error: parsed.error }, parsed.status);
  const body = typeof parsed.value?.body === "string" ? parsed.value.body.trim() : "";
  const visibility = parsed.value?.visibility || "public";
  if (!body || body.length > 5000) return json({ error: "المنشور يجب أن يكون بين حرف واحد و5000 حرف." }, 400);
  if (!["public", "followers", "private"].includes(visibility)) return json({ error: "نوع الخصوصية غير صالح." }, 400);
  const id = randomToken(16), now = new Date().toISOString();
  await env.DB.prepare("INSERT INTO social_posts (id, author_id, body, visibility, status, created_at, updated_at) VALUES (?, ?, ?, ?, 'published', ?, ?)")
    .bind(id, user.id, body, visibility, now, now).run();
  return json({ post: { id, author_id: user.id, body, visibility, created_at: now } }, 201);
}
