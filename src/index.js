const json = (data, status = 200, headers = {}) =>
  new Response(JSON.stringify(data), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "no-store",
      "x-content-type-options": "nosniff",
      ...headers,
    },
  });

const SESSION_COOKIE = "onway_session";
const SESSION_MAX_AGE = 60 * 60 * 24 * 365;

function randomToken(bytes = 32) {
  const data = crypto.getRandomValues(new Uint8Array(bytes));
  let binary = "";
  for (const byte of data) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

async function sha256(value) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

function getCookie(request, name) {
  const cookie = request.headers.get("Cookie") || "";
  const entry = cookie.split(";").map((part) => part.trim()).find((part) => part.startsWith(name + "="));
  return entry ? entry.slice(name.length + 1) : null;
}

function sessionCookie(token) {
  return `${SESSION_COOKIE}=${token}; Max-Age=${SESSION_MAX_AGE}; Path=/; HttpOnly; Secure; SameSite=Lax`;
}

function clearSessionCookie() {
  return `${SESSION_COOKIE}=; Max-Age=0; Path=/; HttpOnly; Secure; SameSite=Lax`;
}

async function getAccount(request, env) {
  const token = getCookie(request, SESSION_COOKIE);
  if (!token) return null;
  const tokenHash = await sha256(token);
  const row = await env.DB.prepare(
    `SELECT a.id, a.qr_token, a.status, a.requests_paused, a.request_expiry_hours
     FROM account_sessions s
     JOIN accounts a ON a.id = s.account_id
     WHERE s.token_hash = ? AND a.status = 'active'`
  ).bind(tokenHash).first();
  if (row) {
    await env.DB.prepare("UPDATE account_sessions SET last_used_at = ? WHERE token_hash = ?")
      .bind(Math.floor(Date.now() / 1000), tokenHash).run();
  }
  return row || null;
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    if (url.pathname === "/api/health") {
      if (request.method !== "GET") return json({ error: "Method not allowed" }, 405);
      return json({ service: "ONWAY API", status: "ready", stage: "account-foundation" });
    }

    if (url.pathname === "/api/db-health") {
      if (request.method !== "GET") return json({ error: "Method not allowed" }, 405);
      try {
        await env.DB.prepare("SELECT 1 AS ok").first();
        return json({ service: "ONWAY D1", status: "connected" });
      } catch {
        return json({ service: "ONWAY D1", status: "unavailable" }, 503);
      }
    }

    if (url.pathname === "/api/account" && request.method === "POST") {
      try {
        // Reuse the current account if this browser already has a valid session.
        const existing = await getAccount(request, env);
        if (existing) {
          return json({
            accountId: existing.id,
            qrToken: existing.qr_token,
            requestExpiryHours: existing.request_expiry_hours,
            requestsPaused: Boolean(existing.requests_paused),
          });
        }

        const accountId = crypto.randomUUID();
        const qrToken = randomToken(32);
        const sessionToken = randomToken(32);
        const tokenHash = await sha256(sessionToken);
        const now = Math.floor(Date.now() / 1000);

        await env.DB.batch([
          env.DB.prepare(
            "INSERT INTO accounts (id, qr_token, created_at) VALUES (?, ?, ?)"
          ).bind(accountId, qrToken, now),
          env.DB.prepare(
            "INSERT INTO account_sessions (id, account_id, token_hash, created_at, last_used_at) VALUES (?, ?, ?, ?, ?)"
          ).bind(crypto.randomUUID(), accountId, tokenHash, now, now),
        ]);

        return json({
          accountId,
          qrToken,
          requestExpiryHours: 1,
          requestsPaused: false,
        }, 201, { "set-cookie": sessionCookie(sessionToken) });
      } catch {
        return json({ error: "Account could not be created" }, 503);
      }
    }

    if (url.pathname === "/api/account" && request.method === "GET") {
      try {
        const account = await getAccount(request, env);
        if (!account) return json({ error: "Not authenticated" }, 401);
        return json({
          accountId: account.id,
          qrToken: account.qr_token,
          requestExpiryHours: account.request_expiry_hours,
          requestsPaused: Boolean(account.requests_paused),
        });
      } catch {
        return json({ error: "Account lookup unavailable" }, 503);
      }
    }

    if (url.pathname === "/api/logout" && request.method === "POST") {
      try {
        const token = getCookie(request, SESSION_COOKIE);
        if (token) {
          await env.DB.prepare("DELETE FROM account_sessions WHERE token_hash = ?")
            .bind(await sha256(token)).run();
        }
        return json({ status: "logged_out" }, 200, { "set-cookie": clearSessionCookie() });
      } catch {
        return json({ error: "Logout unavailable" }, 503);
      }
    }

    if (url.pathname.startsWith("/api/")) {
      return json({ error: "API endpoint not implemented" }, 404);
    }

    return env.ASSETS.fetch(request);
  },
};
