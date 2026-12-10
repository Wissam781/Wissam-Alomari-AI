import { json, readJson, validOrigin, currentUser, randomToken } from "../../_lib/auth.js";
export async function onRequestPost({ request, env }) {
  if (!env.DB) return json({ error: "قاعدة البيانات غير مربوطة بعد." }, 503);
  if (!validOrigin(request)) return json({ error: "مصدر الطلب غير مسموح." }, 403);
  const user = await currentUser(request, env);
  if (!user) return json({ error: "سجل الدخول أولاً." }, 401);
  const parsed = await readJson(request);
  if (parsed.error) return json({ error: parsed.error }, parsed.status);
  const targetId = parsed.value?.targetUserId;
  if (typeof targetId !== "string" || targetId === user.id) return json({ error: "الحساب المستهدف غير صالح." }, 400);
  const reciprocal = await env.DB.prepare("SELECT COUNT(*) AS total FROM dm_permissions WHERE status = 'accepted' AND ((requester_id = ? AND recipient_id = ?) OR (requester_id = ? AND recipient_id = ?))")
    .bind(user.id, targetId, targetId, user.id).first();
  if (reciprocal?.total !== 2) return json({ error: "المحادثة الخاصة تتطلب موافقة متبادلة من الطرفين." }, 403);
  const existing = await env.DB.prepare(`SELECT a.conversation_id AS id FROM dm_participants a
    JOIN dm_participants b ON b.conversation_id = a.conversation_id
    WHERE a.user_id = ? AND b.user_id = ? LIMIT 1`).bind(user.id, targetId).first();
  if (existing) return json({ conversationId: existing.id, existing: true });
  const id = randomToken(16), now = new Date().toISOString();
  await env.DB.prepare("INSERT INTO dm_conversations (id, created_at) VALUES (?, ?)").bind(id, now).run();
  await env.DB.prepare("INSERT INTO dm_participants (conversation_id, user_id, joined_at) VALUES (?, ?, ?), (?, ?, ?)")
    .bind(id, user.id, now, id, targetId, now).run();
  return json({ conversationId: id, existing: false }, 201);
}
