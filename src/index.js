const json = (data, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "no-store",
      "x-content-type-options": "nosniff",
    },
  });

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    // First backend milestone: a non-sensitive health endpoint.
    if (url.pathname === "/api/health") {
      if (request.method !== "GET") {
        return json({ error: "Method not allowed" }, 405);
      }

      return json({
        service: "ONWAY API",
        status: "ready",
        stage: "backend-foundation",
      });
    }

    // Verify that the preview deployment can reach its isolated D1 database.
    if (url.pathname === "/api/db-health") {
      if (request.method !== "GET") {
        return json({ error: "Method not allowed" }, 405);
      }

      try {
        await env.DB.prepare("SELECT 1 AS ok").first();
        return json({ service: "ONWAY D1", status: "connected" });
      } catch {
        return json({ service: "ONWAY D1", status: "unavailable" }, 503);
      }
    }

    // Keep future API routes separate from the static app shell.
    if (url.pathname.startsWith("/api/")) {
      return json({ error: "API endpoint not implemented" }, 404);
    }

    // All non-API requests continue to use the existing static app assets.
    return env.ASSETS.fetch(request);
  },
};
