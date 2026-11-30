export async function onRequestGet({ env }) {
  const aiConfigured = Boolean(env.AI && typeof env.AI.run === "function");
  return new Response(JSON.stringify({
    service: "WISSAM AL-OMARI AI",
    status: "ok",
    ai_binding: aiConfigured ? "configured" : "missing",
    checked_at: new Date().toISOString()
  }), {
    status: 200,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "no-store",
      "x-content-type-options": "nosniff"
    }
  });
}

export async function onRequest({ request }) {
  if (request.method !== "GET") {
    return new Response(JSON.stringify({ error: "استخدم GET." }), {
      status: 405,
      headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" }
    });
  }
  return onRequestGet({ env: {} });
}
