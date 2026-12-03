const SESSION_COOKIE = "wissam_session";
const SESSION_SECONDS = 60 * 60 * 24 * 7;
const encoder = new TextEncoder();

export function json(data, status = 200, headers = {}) {
  return new Response(JSON.stringify(data), { status, headers: {
    "content-type": "application/json; charset=utf-8",
    "cache-control": "no-store",
    "x-content-type-options": "nosniff",
    "referrer-policy": "no-referrer",
    ...headers
  }});
}

export function validOrigin(request) {
  const origin = request.headers.get("origin");
  if (origin && origin !== new URL(request.url).origin) return false;
  if (request.headers.get("sec-fetch-site") === "cross-site") return false;
  return true;
}

export async function readJson(request, maxBytes = 8192) {
  if (!(request.headers.get("content-type") || "").toLowerCase().includes("application/json")) {
    return { error: "يجب إرسال الطلب بصيغة JSON.", status: 415 };
  }
  const length = Number(request.headers.get("content-length"));
  if (Number.isFinite(length) && length > maxBytes) return { error: "حجم الطلب أكبر من الحد المسموح.", status: 413 };
  try {
    const reader = request.body?.getReader();
    if (!reader) return { error: "جسم الطلب فارغ.", status: 400 };
    const chunks = []; let size = 0;
    while (true) {
      const part = await reader.read();
      if (part.done) break;
      size += part.value.byteLength;
      if (size > maxBytes) { await reader.cancel(); return { error: "حجم الطلب أكبر من الحد المسموح.", status: 413 }; }
      chunks.push(part.value);
    }
    const bytes = new Uint8Array(size); let offset = 0;
    for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.length; }
    return { value: JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes)) };
  } catch { return { error: "تعذرت قراءة بيانات الطلب.", status: 400 }; }
}

export function randomToken(bytes = 32) {
  const data = crypto.getRandomValues(new Uint8Array(bytes));
  return Array.from(data, b => b.toString(16).padStart(2, "0")).join("");
}

export async function sha256(value) {
  const digest = await crypto.subtle.digest("SHA-256", encoder.encode(value));
  return Array.from(new Uint8Array(digest), b => b.toString(16).padStart(2, "0")).join("");
}

export async function hashPassword(password, salt = randomToken(16)) {
  const key = await crypto.subtle.importKey("raw", encoder.encode(password), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits({ name: "PBKDF2", salt: Uint8Array.from(salt.match(/.{2}/g), x => parseInt(x, 16)), iterations: 210000, hash: "SHA-256" }, key, 256);
  return { salt, hash: Array.from(new Uint8Array(bits), b => b.toString(16).padStart(2, "0")).join("") };
}

export async function verifyPassword(password, salt, expected) {
  const actual = await hashPassword(password, salt);
  return constantTimeEqual(actual.hash, expected);
}

function constantTimeEqual(a, b) {
  if (typeof a !== "string" || typeof b !== "string" || a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

export function cookieValue(request, name = SESSION_COOKIE) {
  const header = request.headers.get("cookie") || "";
  for (const part of header.split(";")) {
    const index = part.indexOf("=");
    if (index > 0 && part.slice(0, index).trim() === name) return part.slice(index + 1).trim();
  }
  return "";
}

export function sessionCookie(token) {
  return `${SESSION_COOKIE}=${token}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${SESSION_SECONDS}`;
}

export function clearSessionCookie() {
  return `${SESSION_COOKIE}=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0`;
}

export async function createSession(db, userId) {
  const token = randomToken();
  const tokenHash = await sha256(token);
  const now = new Date();
  const expires = new Date(now.getTime() + SESSION_SECONDS * 1000).toISOString();
  await db.prepare("INSERT INTO sessions (token_hash, user_id, expires_at, created_at) VALUES (?, ?, ?, ?)")
    .bind(tokenHash, userId, expires, now.toISOString()).run();
  return token;
}

export async function currentUser(request, env) {
  if (!env.DB) return null;
  const token = cookieValue(request);
  if (!token) return null;
  const hash = await sha256(token);
  const row = await env.DB.prepare(
    "SELECT u.id, u.email, u.display_name, u.role, u.status FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token_hash = ? AND s.expires_at > ? LIMIT 1"
  ).bind(hash, new Date().toISOString()).first();
  return row?.status === "active" ? row : null;
}

export async function hitLimit(db, key, max, windowSeconds) {
  const now = new Date();
  const row = await db.prepare("SELECT window_started_at, attempts FROM auth_limits WHERE key_hash = ?").bind(await sha256(key)).first();
  const started = row ? Date.parse(row.window_started_at) : 0;
  const inWindow = row && Number.isFinite(started) && now.getTime() - started < windowSeconds * 1000;
  if (inWindow && row.attempts >= max) return false;
  const start = inWindow ? row.window_started_at : now.toISOString();
  const count = inWindow ? row.attempts + 1 : 1;
  await db.prepare("INSERT INTO auth_limits (key_hash, window_started_at, attempts) VALUES (?, ?, ?) ON CONFLICT(key_hash) DO UPDATE SET window_started_at = excluded.window_started_at, attempts = excluded.attempts")
    .bind(await sha256(key), start, count).run();
  return true;
}

export async function audit(db, actorId, action, targetId = null, details = null) {
  await db.prepare("INSERT INTO audit_logs (actor_user_id, action, target_user_id, details, created_at) VALUES (?, ?, ?, ?, ?)")
    .bind(actorId, action, targetId, details ? JSON.stringify(details) : null, new Date().toISOString()).run();
}
