const PROVIDERS = {
  openai: { enabled: "OPENAI_ENABLED", key: "OPENAI_API_KEY" },
  gemini: { enabled: "GEMINI_ENABLED", key: "GEMINI_API_KEY" },
  groq: { enabled: "GROQ_ENABLED", key: "GROQ_API_KEY" },
  anthropic: { enabled: "ANTHROPIC_ENABLED", key: "ANTHROPIC_API_KEY" }
};

export async function onRequest({ request, env }) {
  if (request.method !== "GET") {
    return json({ error: "استخدم GET." }, 405);
  }

  // Report configuration only; never expose keys or call any paid provider.
  const providers = Object.fromEntries(Object.entries(PROVIDERS).map(([name, config]) => [
    name,
    {
      enabled: env[config.enabled] === "true",
      api_key_configured: typeof env[config.key] === "string" && env[config.key].length > 0
    }
  ]));

  return json({
    service: "WISSAM AL-OMARI AI",
    status: "ok",
    ai_provider_order: typeof env.AI_PROVIDER_ORDER === "string"
      ? env.AI_PROVIDER_ORDER
      : "openai,gemini,groq,anthropic",
    providers,
    // Keep these fields for older status panels.
    ai_provider: "openai",
    ai_enabled: providers.openai.enabled,
    api_key_configured: providers.openai.api_key_configured,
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
