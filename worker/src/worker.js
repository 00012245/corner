// Puente del secretario de Corner. Guarda la clave de la API y solo atiende a quien tiene el código de acceso.
// No guarda ni registra mensajes. Las herramientas se ejecutan en la app, no aquí.
import Anthropic from "@anthropic-ai/sdk";

const MAX_BYTES = 3_000_000; // cabe una foto reducida

const json = (body, status, headers) =>
  new Response(JSON.stringify(body), { status, headers: { ...headers, "content-type": "application/json" } });

// Compara resúmenes para que el tiempo de respuesta no dé pistas del código.
async function sameSecret(a, b) {
  const hash = async (s) => new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)));
  const [x, y] = await Promise.all([hash(a), hash(b)]);
  return x.reduce((diff, v, i) => diff | (v ^ y[i]), 0) === 0;
}

export default {
  async fetch(request, env) {
    const origin = request.headers.get("origin");
    const cors = {
      "access-control-allow-origin": env.ALLOWED_ORIGIN || "null",
      "access-control-allow-methods": "POST",
      "access-control-allow-headers": "authorization, content-type",
      "access-control-max-age": "86400",
      vary: "origin",
    };
    if (!env.ANTHROPIC_API_KEY || !env.ALLOWED_ORIGIN || (env.CORNER_TOKEN || "").length < 20)
      return json({ code: "not_configured" }, 500, { ...cors, "access-control-allow-origin": origin || "null" });
    if (origin !== env.ALLOWED_ORIGIN) return json({ code: "bad_origin" }, 403, { "access-control-allow-origin": origin || "null" });
    if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });
    if (request.method !== "POST") return json({ code: "bad_request" }, 405, cors);

    const token = (request.headers.get("authorization") || "").replace(/^Bearer /, "");
    if (!(await sameSecret(token, env.CORNER_TOKEN))) return json({ code: "bad_token" }, 401, cors);

    const text = await request.text();
    if (text.length > MAX_BYTES) return json({ code: "prompt_too_large" }, 413, cors);
    let body;
    try {
      body = JSON.parse(text);
    } catch {
      return json({ code: "bad_request" }, 400, cors);
    }
    if (typeof body?.system !== "string" || !Array.isArray(body.messages) || !Array.isArray(body.tools))
      return json({ code: "bad_request" }, 400, cors);

    try {
      const client = new Anthropic({ apiKey: env.ANTHROPIC_API_KEY });
      // El modelo y los límites se fijan aquí: la app no puede cambiarlos.
      const r = await client.beta.messages.create(
        {
          model: env.MODEL || "claude-opus-5-6",
          max_tokens: 16000,
          thinking: { type: "adaptive" },
          // schema: respuesta en JSON con forma fija, para leer fotos
          output_config: { effort: "low", ...(body.schema ? { format: { type: "json_schema", schema: body.schema } } : null) },
          cache_control: { type: "ephemeral" },
          betas: ["server-side-fallback-2026-07-01"],
          fallbacks: "default",
          system: body.system,
          ...(body.tools.length ? { tools: body.tools } : null),
          messages: body.messages,
        },
        { signal: request.signal },
      );
      return json({ content: r.content, stop_reason: r.stop_reason }, 200, cors);
    } catch (e) {
      if (e instanceof Anthropic.AuthenticationError || e instanceof Anthropic.PermissionDeniedError) return json({ code: "bad_key" }, 502, cors);
      if (e instanceof Anthropic.RateLimitError) return json({ code: "rate_limited" }, 429, cors);
      if (e instanceof Anthropic.BadRequestError) {
        console.error("La API ha rechazado la petición:", e.message);
        return json({ code: /credit balance/i.test(e.message) ? "no_credit" : "api_rejected" }, 502, cors);
      }
      return json({ code: "upstream_error" }, 502, cors);
    }
  },
};
