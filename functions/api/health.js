export async function onRequest({ request, env }) {
  if (request.method !== "GET") {
    return json({ error: "استخدم GET." }, 405);
  }
  const aiConfigured = Boolean(env.AI && typeof env.AI.run === "function");
  return json({
    service: "WISSAM AL-OMARI AI",
    status: "ok",
    ai_binding: aiConfigured ? "configured" : "missing",
    checked_at: new Date().toISOString()
  }, 200);
}

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "no-store",
      "x-content-type-options": "nosniff"
    }
  });
}
