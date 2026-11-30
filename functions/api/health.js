export async function onRequest({ request, env }) {
  if (request.method !== "GET") {
    return json({ error: "استخدم GET." }, 405);
  }

  // Report configuration only; never expose the API key or call the paid API.
  const apiKeyConfigured = typeof env.OPENAI_API_KEY === "string" && env.OPENAI_API_KEY.length > 0;
  const enabled = env.OPENAI_ENABLED === "true";

  return json({
    service: "WISSAM AL-OMARI AI",
    status: "ok",
    ai_provider: "openai",
    ai_enabled: enabled,
    api_key_configured: apiKeyConfigured,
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
