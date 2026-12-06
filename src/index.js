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

    // Public contact page opened by scanning an ONWAY QR.
    if (url.pathname.startsWith("/c/") && request.method === "GET") {
      const qrToken = decodeURIComponent(url.pathname.slice(3));
      if (!/^[A-Za-z0-9_-]{32,64}$/.test(qrToken)) return new Response("This ONWAY address is not valid.", { status: 404 });
      const owner = await env.DB.prepare("SELECT id, requests_paused, status FROM accounts WHERE qr_token = ?").bind(qrToken).first();
      if (!owner || owner.status !== "active") return new Response("This QR Code is no longer active.", { status: 404, headers: { "content-type": "text/plain; charset=utf-8" } });
      if (owner.requests_paused) return new Response("Contact requests are temporarily paused.", { headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store" } });
      const page = `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="theme-color" content="#0A1F44"><title>Contact via ONWAY</title><style>*{box-sizing:border-box}body{margin:0;min-height:100vh;background:#081a37;color:#f5f8ff;font:16px/1.5 Arial,sans-serif;display:grid;place-items:center;padding:20px}.card{width:min(100%,480px);background:#102b55;border:1px solid #24456f;border-radius:20px;padding:26px}h1{margin:0 0 8px;font-size:28px}.muted{color:#a9bad5}textarea{width:100%;min-height:130px;resize:vertical;background:#071a36;color:#fff;border:1px solid #2b4c76;border-radius:12px;padding:13px;font:inherit}button{width:100%;margin-top:14px;border:0;border-radius:12px;padding:14px;background:linear-gradient(100deg,#00D4FF,#3B6EFF);color:#04152f;font-weight:700;font-size:16px}button:disabled{opacity:.6}#status{margin-top:14px;color:#a9bad5;white-space:pre-wrap;overflow-wrap:anywhere}.lang{display:flex;justify-content:flex-end;margin-bottom:12px}.lang button{width:auto;margin:0;padding:7px 12px;background:#17375f;color:#f5f8ff;border:1px solid #31577f}</style><main class="card"><div class="lang"><button id="lang" type="button">العربية</button></div><h1>ONWAY</h1><p id="intro" class="muted">Send a short contact request. Your phone number and personal details are not shared.</p><form id="request" novalidate><label id="messageLabel" for="message">Your message (up to 200 characters)</label><p><textarea id="message" maxlength="200" required placeholder="Write your request…"></textarea></p><button id="send" type="button">Send request</button></form><p id="status" role="status" aria-live="polite"></p></main><script>
const form=document.getElementById('request'),status=document.getElementById('status'),button=document.getElementById('send'),messageField=document.getElementById('message'),qrToken="__QR_TOKEN__";
let lang=(navigator.language||'en').toLowerCase().startsWith('ar')?'ar':'en';
const copy={en:{intro:'Send a short contact request. Your phone number and personal details are not shared.',label:'Your message (up to 200 characters)',placeholder:'Write your request…',send:'Send request',sending:'Sending…',empty:'Please enter a message.',success:'Your request was sent successfully. The owner must accept it before a conversation can begin.',failed:'The request could not be sent.',network:'Connection problem. Please try again.',lang:'العربية'},ar:{intro:'أرسل طلب تواصل قصيراً. لن يظهر رقم هاتفك أو أي معلومات شخصية لصاحب الحساب.',label:'رسالتك (حتى 200 حرف)',placeholder:'اكتب طلب التواصل…',send:'إرسال الطلب',sending:'جارٍ إرسال الطلب…',empty:'يرجى كتابة رسالة أولاً.',success:'تم إرسال طلبك بنجاح. يجب أن يوافق صاحب الحساب قبل بدء المحادثة.',failed:'تعذّر إرسال الطلب.',network:'حدثت مشكلة في الاتصال. حاول مجدداً.',lang:'English'}};
function applyLanguage(){const c=copy[lang];document.documentElement.lang=lang;document.documentElement.dir=lang==='ar'?'rtl':'ltr';document.getElementById('intro').textContent=c.intro;document.getElementById('messageLabel').textContent=c.label;messageField.placeholder=c.placeholder;button.textContent=c.send;document.getElementById('lang').textContent=c.lang;}
document.getElementById('lang').addEventListener('click',()=>{lang=lang==='ar'?'en':'ar';applyLanguage();});
let visitorId='';
try{visitorId=localStorage.getItem('onway_visitor_id')||'';}catch{}
if(!visitorId){visitorId=crypto.randomUUID?crypto.randomUUID():([1e7]+-1e3+-4e3+-8e3+-1e11).replace(/[018]/g,c=>(c^crypto.getRandomValues(new Uint8Array(1))[0]&15>>c/4).toString(16));try{localStorage.setItem('onway_visitor_id',visitorId);}catch{}}
async function sendRequest(event){
 if(event)event.preventDefault();
 const c=copy[lang],message=messageField.value.trim();
 if(!message){status.textContent=c.empty;messageField.focus();return;}
 if(button.disabled)return;
 button.disabled=true;status.textContent=c.sending;
 try{
  const response=await fetch('/api/contact-requests',{method:'POST',credentials:'same-origin',cache:'no-store',headers:{'content-type':'application/json','accept':'application/json'},body:JSON.stringify({qrToken,visitorId,message})});
  const data=await response.json().catch(()=>({}));
  if(response.status!==201||data.status!=='pending'||!data.requestId){
   const detail=data.error||c.failed;
   throw new Error(detail+(data.stage?' · '+data.stage:'')+(data.reason?' · '+data.reason:'')+(data.traceId?' · Ref: '+data.traceId:'')+' · HTTP '+response.status);
  }
  form.hidden=true;status.textContent=c.success;
 }catch(error){status.textContent=(error&&error.message?error.message:c.network);}
 finally{button.disabled=false;}
}
button.addEventListener('click',sendRequest);
form.addEventListener('submit',sendRequest);
applyLanguage();
</script></html>`.replace("__QR_TOKEN__", JSON.stringify(qrToken));
      return new Response(page, { headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store", "x-content-type-options": "nosniff", "content-security-policy": "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; connect-src 'self'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'" } });
    }

    if (url.pathname === "/api/health") {
      if (request.method !== "GET") return json({ error: "Method not allowed" }, 405);
      return json({ service: "ONWAY API", status: "ready", stage: "qr-contact-requests" });
    }

    if (url.pathname === "/api/db-health") {
      if (request.method !== "GET") return json({ error: "Method not allowed" }, 405);
      try {
        const requiredTables = [
          "accounts",
          "account_sessions",
          "visitors",
          "contact_requests",
          "visitor_blocks",
          "conversations",
          "scheduled_pauses",
        ];
        const rows = await env.DB.prepare(
          "SELECT name FROM sqlite_master WHERE type = 'table'"
        ).all();
        const present = new Set((rows.results || []).map((row) => row.name));
        const missingTables = requiredTables.filter((name) => !present.has(name));
        if (missingTables.length) {
          return json({
            service: "ONWAY D1",
            status: "schema_incomplete",
            missingTables,
          }, 503);
        }
        return json({
          service: "ONWAY D1",
          status: "connected",
          schema: "ready",
        });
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
      const traceId = crypto.randomUUID();
      try {
        const account = await getAccount(request, env);
        if (!account) return json({ error: "Not authenticated", reason: "session_missing_or_invalid", traceId }, 401);
        return json({
          accountId: account.id,
          qrToken: account.qr_token,
          requestExpiryHours: account.request_expiry_hours,
          requestsPaused: Boolean(account.requests_paused),
        });
      } catch (error) {
        console.error(JSON.stringify({
          event: "onway_account_restore_failed",
          traceId,
          errorName: error && error.name ? String(error.name) : "UnknownError"
        }));
        return json({ error: "Account lookup unavailable", traceId }, 503);
      }
    }

    if (url.pathname === "/api/contact-requests" && request.method === "POST") {
      const traceId = crypto.randomUUID();
      let stage = "read_body";
      try {
        const body = await request.json();
        stage = "validate_input";
        const qrToken = typeof body.qrToken === "string" ? body.qrToken : "";
        const visitorId = typeof body.visitorId === "string" ? body.visitorId : "";
        const message = typeof body.message === "string" ? body.message.trim() : "";
        if (!/^[A-Za-z0-9_-]{32,64}$/.test(qrToken) || !/^[0-9a-f-]{36}$/i.test(visitorId) || message.length < 1 || message.length > 200) {
          console.warn(JSON.stringify({ event: "onway_contact_request_rejected", traceId, stage, reason: "invalid_input" }));
          return json({ error: "Please provide a valid message.", traceId, stage, reason: "invalid_input" }, 400);
        }
        stage = "lookup_owner";
        const owner = await env.DB.prepare("SELECT id, status, requests_paused, request_expiry_hours FROM accounts WHERE qr_token = ?").bind(qrToken).first();
        if (!owner || owner.status !== "active") {
          stage = "lookup_owner";
          console.warn(JSON.stringify({ event: "onway_contact_request_rejected", traceId, stage, reason: "qr_not_found_or_inactive" }));
          return json({ error: "This QR Code is no longer active.", traceId, stage, reason: "qr_not_found_or_inactive" }, 404);
        }
        if (owner.requests_paused) {
          stage = "lookup_owner";
          console.warn(JSON.stringify({ event: "onway_contact_request_rejected", traceId, stage, reason: "requests_paused" }));
          return json({ error: "Contact requests are temporarily paused.", traceId, stage, reason: "requests_paused" }, 403);
        }
        const now = Math.floor(Date.now() / 1000);
        stage = "expire_previous_requests";
        await env.DB.prepare("UPDATE contact_requests SET status = 'expired' WHERE owner_account_id = ? AND visitor_id = ? AND status IN ('pending','viewed') AND expires_at <= ?").bind(owner.id, visitorId, now).run();
        stage = "check_block";
        const blocked = await env.DB.prepare("SELECT 1 AS blocked FROM visitor_blocks WHERE owner_account_id = ? AND visitor_id = ?").bind(owner.id, visitorId).first();
        if (blocked) {
          stage = "check_block";
          console.warn(JSON.stringify({ event: "onway_contact_request_rejected", traceId, stage, reason: "visitor_blocked" }));
          return json({ error: "You cannot send a request to this ONWAY address.", traceId, stage, reason: "visitor_blocked" }, 403);
        }
        stage = "check_duplicate";
        const existing = await env.DB.prepare("SELECT id FROM contact_requests WHERE owner_account_id = ? AND visitor_id = ? AND status IN ('pending','viewed') AND expires_at > ?").bind(owner.id, visitorId, now).first();
        if (existing) {
          stage = "check_duplicate";
          console.warn(JSON.stringify({ event: "onway_contact_request_rejected", traceId, stage, reason: "duplicate_pending_request" }));
          return json({ error: "You already have a pending request to this address.", traceId, stage, reason: "duplicate_pending_request" }, 409);
        }
        stage = "save_visitor";
        await env.DB.prepare("INSERT OR IGNORE INTO visitors (id, created_at) VALUES (?, ?)").bind(visitorId, now).run();
        const requestId = crypto.randomUUID();
        const expiresAt = now + (Number(owner.request_expiry_hours) || 1) * 3600;
        stage = "insert_request";
        await env.DB.prepare("INSERT INTO contact_requests (id, owner_account_id, visitor_id, message, status, created_at, expires_at) VALUES (?, ?, ?, ?, 'pending', ?, ?)").bind(requestId, owner.id, visitorId, message, now, expiresAt).run();
        stage = "verify_saved_request";
        const saved = await env.DB.prepare("SELECT id, status FROM contact_requests WHERE id = ? AND owner_account_id = ?").bind(requestId, owner.id).first();
        if (!saved || saved.status !== "pending") {
          console.error(JSON.stringify({ event: "onway_contact_request_not_confirmed", traceId, stage }));
          return json({ error: "The request was received but could not be confirmed. Please try again.", traceId, stage }, 503);
        }
        console.log(JSON.stringify({ event: "onway_contact_request_saved", traceId, stage, status: saved.status }));
        return json({ status: "pending", requestId, traceId }, 201);
      } catch (error) {
        console.error(JSON.stringify({
          event: "onway_contact_request_failed",
          traceId,
          stage,
          errorName: error && error.name ? String(error.name) : "UnknownError"
        }));
        return json({ error: "The request could not be sent. Please try again.", traceId, stage }, 503);
      }
    }

    if (url.pathname === "/api/contact-requests" && request.method === "GET") {
      const traceId = crypto.randomUUID();
      let stage = "authenticate_owner";
      try {
        const account = await getAccount(request, env);
        if (!account) return json({ error: "Not authenticated", reason: "session_missing_or_invalid", traceId }, 401);
        const now = Math.floor(Date.now() / 1000);
        stage = "expire_old_requests";
        await env.DB.prepare("UPDATE contact_requests SET status = 'expired' WHERE owner_account_id = ? AND status IN ('pending','viewed') AND expires_at <= ?").bind(account.id, now).run();
        stage = "read_requests";
        const rows = await env.DB.prepare(
          "SELECT id, visitor_id, message, status, created_at, expires_at FROM contact_requests WHERE owner_account_id = ? AND status IN ('pending','viewed') AND expires_at > ? ORDER BY created_at ASC"
        ).bind(account.id, now).all();
        stage = "mark_requests_viewed";
        await env.DB.prepare("UPDATE contact_requests SET status = 'viewed' WHERE owner_account_id = ? AND status = 'pending' AND expires_at > ?").bind(account.id, now).run();
        stage = "check_active_conversation";
        const active = await env.DB.prepare("SELECT id FROM conversations WHERE owner_account_id = ? AND status = 'active' LIMIT 1").bind(account.id).first();
        const requests = rows.results || [];
        return json({ requests, requestCount: requests.length, activeConversation: Boolean(active), traceId });
      } catch (error) {
        console.error(JSON.stringify({
          event: "onway_load_requests_failed",
          traceId,
          stage,
          errorName: error && error.name ? String(error.name) : "UnknownError"
        }));
        return json({ error: "Requests could not be loaded", traceId }, 503);
      }
    }

    if (url.pathname.startsWith("/api/contact-requests/") && url.pathname.endsWith("/respond") && request.method === "POST") {
      try {
        const account = await getAccount(request, env);
        if (!account) return json({ error: "Not authenticated" }, 401);
        const requestId = url.pathname.split("/")[3];
        const body = await request.json();
        const action = body.action;
        if (!["accept", "reject"].includes(action)) return json({ error: "Invalid action" }, 400);
        const now = Math.floor(Date.now() / 1000);
        await env.DB.prepare("UPDATE contact_requests SET status = 'expired' WHERE owner_account_id = ? AND status IN ('pending','viewed') AND expires_at <= ?").bind(account.id, now).run();
        const item = await env.DB.prepare("SELECT id, visitor_id, status, expires_at FROM contact_requests WHERE id = ? AND owner_account_id = ?").bind(requestId, account.id).first();
        if (!item || !["pending", "viewed"].includes(item.status) || item.expires_at <= now) return json({ error: "This request is no longer available." }, 404);
        if (action === "reject") {
          await env.DB.prepare("UPDATE contact_requests SET status = 'rejected', responded_at = ? WHERE id = ? AND owner_account_id = ? AND status IN ('pending','viewed')").bind(now, requestId, account.id).run();
          return json({ status: "rejected" });
        }
        const active = await env.DB.prepare("SELECT id FROM conversations WHERE owner_account_id = ? AND status = 'active' LIMIT 1").bind(account.id).first();
        if (active) return json({ error: "End your active conversation before accepting another request." }, 409);
        const conversationId = crypto.randomUUID();
        try {
          await env.DB.batch([
            env.DB.prepare("UPDATE contact_requests SET status = 'accepted', responded_at = ? WHERE id = ? AND owner_account_id = ? AND status IN ('pending','viewed')").bind(now, requestId, account.id),
            env.DB.prepare("INSERT INTO conversations (id, owner_account_id, visitor_id, request_id, status, started_at) VALUES (?, ?, ?, ?, 'active', ?)").bind(conversationId, account.id, item.visitor_id, requestId, now)
          ]);
        } catch {
          return json({ error: "Another conversation may already be active. Refresh and try again." }, 409);
        }
        return json({ status: "accepted", conversationId });
      } catch {
        return json({ error: "The request could not be processed." }, 503);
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
