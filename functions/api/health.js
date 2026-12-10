import { getProviderStatus } from "./chat.js";

export async function onRequest({ request, env }) {
  if (request.method !== "GET") return json({ error: "استخدم GET." }, 405);
  const providers = getProviderStatus(env);
  return json({
    service: "WISSAM AL-OMARI AI",
    status: "ok",
    ai_enabled: env.AI_ENABLED === "true" && env.OPENAI_ENABLED !== "false",
    configured_provider_count: providers.filter(provider => provider.configured).length,
    providers,
    checked_at: new Date().toISOString()
  });
}

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", "x-content-type-options": "nosniff" }
  });
}
