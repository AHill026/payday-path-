const PLAID_BASE = "https://sandbox.plaid.com";
// Must match the exact redirect URI registered in the Plaid Dashboard for Sandbox OAuth.
const PLAID_REDIRECT_URI = "https://payday-path-iphone-test.payday-path-sandbox-preview.pages.dev/";
const ALLOWED_ORIGIN = "https://ahill026.github.io";
const SUPABASE_URL = "https://dvqxaiatokaaxczprhim.supabase.co";
const SUPABASE_ISSUER = SUPABASE_URL + "/auth/v1";
const SUPABASE_JWKS_URL = SUPABASE_URL + "/auth/v1/.well-known/jwks.json";

let jwksCache = null;
let jwksFetchedAt = 0;

function isAllowedOrigin(origin) {
  if (origin === ALLOWED_ORIGIN) return true;
  if (typeof origin !== "string") return false;
  try {
    const parsed = new URL(origin);
    if (parsed.protocol !== "https:" || parsed.origin !== origin) return false;
    const projectHost = "payday-path-sandbox-preview.pages.dev";
    return parsed.hostname === projectHost || parsed.hostname.endsWith("." + projectHost);
  } catch {
    return false;
  }
}
function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      "Access-Control-Allow-Origin": ALLOWED_ORIGIN,
      "Vary": "Origin"
    }
  });
}
function decodeBase64Url(value) {
  const base64 = value.replace(/-/g, "+").replace(/_/g, "/") + "=".repeat((4 - value.length % 4) % 4);
  const binary = atob(base64);
  return Uint8Array.from(binary, c => c.charCodeAt(0));
}
function decodeJwtPart(value) {
  return JSON.parse(new TextDecoder().decode(decodeBase64Url(value)));
}
async function getJwks() {
  if (jwksCache && Date.now() - jwksFetchedAt < 5 * 60 * 1000) return jwksCache;
  const response = await fetch(SUPABASE_JWKS_URL, { cache: "no-store" });
  if (!response.ok) throw new Error("Could not retrieve Supabase signing keys");
  const data = await response.json();
  if (!data || !Array.isArray(data.keys) || data.keys.length === 0) throw new Error("Supabase signing keys are unavailable");
  jwksCache = data;
  jwksFetchedAt = Date.now();
  return data;
}
async function authenticate(request) {
  const authorization = request.headers.get("Authorization") || "";
  const match = authorization.match(/^Bearer\s+([A-Za-z0-9._~-]+)$/i);
  if (!match) throw Object.assign(new Error("Authentication required"), { status: 401 });
  const token = match[1];
  const parts = token.split(".");
  if (parts.length !== 3) throw Object.assign(new Error("Invalid access token"), { status: 401 });
  let header, claims;
  try {
    header = decodeJwtPart(parts[0]);
    claims = decodeJwtPart(parts[1]);
  } catch {
    throw Object.assign(new Error("Invalid access token"), { status: 401 });
  }
  if (header.alg !== "ES256" || typeof header.kid !== "string") {
    throw Object.assign(new Error("Unsupported access token"), { status: 401 });
  }
  const now = Math.floor(Date.now() / 1000);
  const audienceOk = claims.aud === "authenticated" || (Array.isArray(claims.aud) && claims.aud.includes("authenticated"));
  if (
    claims.iss !== SUPABASE_ISSUER ||
    !audienceOk ||
    typeof claims.sub !== "string" ||
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(claims.sub) ||
    typeof claims.exp !== "number" ||
    claims.exp <= now ||
    (typeof claims.nbf === "number" && claims.nbf > now) ||
    claims.role !== "authenticated"
  ) {
    throw Object.assign(new Error("Invalid or expired access token"), { status: 401 });
  }
  const jwks = await getJwks();
  const jwk = jwks.keys.find(key => key.kid === header.kid && key.alg === "ES256" && key.kty === "EC" && key.crv === "P-256" && Array.isArray(key.key_ops) && key.key_ops.includes("verify"));
  if (!jwk) throw Object.assign(new Error("Signing key not recognized"), { status: 401 });
  let valid = false;
  try {
    const publicKey = await crypto.subtle.importKey("jwk", jwk, { name: "ECDSA", namedCurve: "P-256" }, false, ["verify"]);
    valid = await crypto.subtle.verify(
      { name: "ECDSA", hash: "SHA-256" },
      publicKey,
      decodeBase64Url(parts[2]),
      new TextEncoder().encode(parts[0] + "." + parts[1])
    );
  } catch {
    valid = false;
  }
  if (!valid) throw Object.assign(new Error("Invalid access token signature"), { status: 401 });
  return claims.sub;
}
async function plaid(env, path, payload) {
  const response = await fetch(PLAID_BASE + path, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "PLAID-CLIENT-ID": env.PLAID_CLIENT_ID,
      "PLAID-SECRET": env.PLAID_SECRET
    },
    body: JSON.stringify(payload)
  });
  const data = await response.json();
  if (!response.ok) {
    const error = new Error(data.error_message || "Plaid request failed");
    error.code = data.error_code || "PLAID_ERROR";
    throw error;
  }
  return data;
}
async function encryptionKey(env) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(env.PLAID_SECRET));
  return crypto.subtle.importKey("raw", digest, { name: "AES-GCM" }, false, ["encrypt", "decrypt"]);
}
function toBase64(bytes) {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary);
}
function fromBase64(value) {
  const binary = atob(value);
  return Uint8Array.from(binary, c => c.charCodeAt(0));
}
async function encryptToken(env, token) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const encrypted = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, await encryptionKey(env), new TextEncoder().encode(token));
  return { ciphertext: toBase64(new Uint8Array(encrypted)), iv: toBase64(iv) };
}
async function decryptToken(env, ciphertext, iv) {
  const decrypted = await crypto.subtle.decrypt({ name: "AES-GCM", iv: fromBase64(iv) }, await encryptionKey(env), fromBase64(ciphertext));
  return new TextDecoder().decode(decrypted);
}
async function handle(request, env) {
  const url = new URL(request.url);
  const origin = request.headers.get("Origin");
  const cors = {
    "Access-Control-Allow-Origin": ALLOWED_ORIGIN,
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type, Authorization",
    "Access-Control-Max-Age": "86400",
    "Vary": "Origin"
  };
  if (request.method === "OPTIONS") {
    return new Response(null, { status: isAllowedOrigin(origin) ? 204 : 403, headers: isAllowedOrigin(origin) ? cors : {} });
  }
  if (request.method === "GET" && url.pathname === "/health") {
    return new Response(JSON.stringify({
      ok: true,
      service: "payday-path-api",
      stage: "sandbox",
      plaidConfigured: Boolean(env.PLAID_CLIENT_ID && env.PLAID_SECRET),
      storageConfigured: Boolean(env.PLAID_DB),
      authConfigured: true
    }), { headers: { ...cors, "Content-Type": "application/json", "Cache-Control": "no-store" } });
  }
  if (!isAllowedOrigin(origin)) {
    return new Response(JSON.stringify({ error: "Origin not allowed" }), { status: 403, headers: { "Content-Type": "application/json", "Cache-Control": "no-store" } });
  }
  if (request.method !== "POST") return json({ error: "Method not allowed" }, 405);
  if (!["/api/create_link_token", "/api/exchange_public_token", "/api/transactions/sync", "/api/transactions/ack"].includes(url.pathname)) {
    return json({ error: "Not found" }, 404);
  }
  let userId;
  try {
    userId = await authenticate(request);
  } catch (error) {
    return json({ error: error.status === 401 ? error.message : "Authentication verification unavailable" }, error.status || 503);
  }
  if (url.pathname === "/api/create_link_token") {
    try {
      const data = await plaid(env, "/link/token/create", {
        user: { client_user_id: userId },
        client_name: "Payday Path",
        products: ["transactions"],
        transactions: { days_requested: 90 },
        country_codes: ["US"],
        language: "en",
        redirect_uri: PLAID_REDIRECT_URI
      });
      return json({ link_token: data.link_token, expiration: data.expiration });
    } catch (error) {
      return json({ error: "Could not create Plaid Link token", code: error.code || "PLAID_ERROR" }, 502);
    }
  }
  if (url.pathname === "/api/exchange_public_token") {
    try {
      const body = await request.json();
      if (!body || typeof body.public_token !== "string" || !body.public_token.startsWith("public-")) return json({ error: "A valid public_token is required" }, 400);
      const exchanged = await plaid(env, "/item/public_token/exchange", { public_token: body.public_token });
      const encrypted = await encryptToken(env, exchanged.access_token);
      const institutionName = typeof body.institution_name === "string" ? body.institution_name.slice(0, 120) : null;
      await env.PLAID_DB.prepare(
        "INSERT INTO plaid_items (id, access_token_ciphertext, access_token_iv, item_id, institution_name, cursor, user_id, updated_at) VALUES (?, ?, ?, ?, ?, NULL, ?, CURRENT_TIMESTAMP) ON CONFLICT(item_id) DO UPDATE SET access_token_ciphertext=excluded.access_token_ciphertext, access_token_iv=excluded.access_token_iv, institution_name=excluded.institution_name, cursor=NULL, updated_at=CURRENT_TIMESTAMP WHERE plaid_items.user_id = excluded.user_id"
      ).bind(exchanged.item_id, encrypted.ciphertext, encrypted.iv, exchanged.item_id, institutionName, userId).run();
      const owner = await env.PLAID_DB.prepare("SELECT user_id FROM plaid_items WHERE item_id = ?").bind(exchanged.item_id).first();
      if (!owner || owner.user_id !== userId) return json({ error: "This Sandbox connection is already associated with another user" }, 409);
      return json({ ok: true, connected: true });
    } catch (error) {
      return json({ error: "Could not exchange the Plaid public token", code: error.code || "EXCHANGE_FAILED" }, 502);
    }
  }
  if (url.pathname === "/api/transactions/ack") {
    try {
      const body = await request.json();
      const updates = body && body.cursor_updates;
      if (!Array.isArray(updates) || updates.length < 1 || updates.length > 20) {
        return json({ error: "Between 1 and 20 cursor updates are required" }, 400);
      }
      const seen = new Set();
      for (const update of updates) {
        if (
          !update ||
          typeof update.item_id !== "string" ||
          update.item_id.length < 1 ||
          update.item_id.length > 128 ||
          seen.has(update.item_id) ||
          !(update.previous_cursor === null || (typeof update.previous_cursor === "string" && update.previous_cursor.length <= 8192)) ||
          typeof update.next_cursor !== "string" ||
          update.next_cursor.length < 1 ||
          update.next_cursor.length > 8192
        ) return json({ error: "Invalid cursor update" }, 400);
        seen.add(update.item_id);
      }
      let acknowledged = 0;
      for (const update of updates) {
        const current = await env.PLAID_DB.prepare(
          "SELECT cursor FROM plaid_items WHERE id = ? AND user_id = ?"
        ).bind(update.item_id, userId).first();
        if (!current) return json({ error: "A bank connection was not found for this account" }, 404);
        if (current.cursor === update.next_cursor) {
          acknowledged += 1;
          continue;
        }
        if (current.cursor !== update.previous_cursor) {
          return json({ error: "A sync checkpoint changed before acknowledgment; safely sync again", acknowledged }, 409);
        }
        const result = await env.PLAID_DB.prepare(
          "UPDATE plaid_items SET cursor = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ? AND user_id = ? AND cursor IS ?"
        ).bind(update.next_cursor, update.item_id, userId, update.previous_cursor).run();
        if (!result.meta || result.meta.changes !== 1) {
          return json({ error: "A sync checkpoint changed before acknowledgment; safely sync again", acknowledged }, 409);
        }
        acknowledged += 1;
      }
      return json({ ok: true, acknowledged });
    } catch (error) {
      return json({ error: "Could not acknowledge Sandbox sync checkpoints", code: error.code || "ACK_FAILED" }, 502);
    }
  }
  if (url.pathname === "/api/transactions/sync") {
    try {
      const items = await env.PLAID_DB.prepare("SELECT id, access_token_ciphertext, access_token_iv, cursor FROM plaid_items WHERE user_id = ? ORDER BY created_at").bind(userId).all();
      if (!items.results.length) return json({ error: "No Sandbox bank connection exists for this account" }, 404);
      const combined = { added: [], modified: [], removed: [] };
      let pendingMore = false;
      const cursorUpdates = [];
      for (const item of items.results) {
        const accessToken = await decryptToken(env, item.access_token_ciphertext, item.access_token_iv);
        let cursor = item.cursor || undefined;
        let hasMore = true;
        let pages = 0;
        while (hasMore && pages < 5) {
          const payload = { access_token: accessToken, count: 500 };
          if (cursor) payload.cursor = cursor;
          const result = await plaid(env, "/transactions/sync", payload);
          combined.added.push(...(result.added || []));
          combined.modified.push(...(result.modified || []));
          combined.removed.push(...(result.removed || []));
          cursor = result.next_cursor;
          hasMore = Boolean(result.has_more);
          pages += 1;
        }
        pendingMore = pendingMore || hasMore;
        if (cursor && cursor !== item.cursor) cursorUpdates.push({ item_id: item.id, previous_cursor: item.cursor || null, next_cursor: cursor });
      }
      const safe = list => list.map(t => ({
        transaction_id: t.transaction_id,
        account_id: t.account_id,
        amount: t.amount,
        iso_currency_code: t.iso_currency_code,
        date: t.date,
        datetime: t.datetime || null,
        name: t.name,
        merchant_name: t.merchant_name || null,
        pending: Boolean(t.pending),
        payment_channel: t.payment_channel || null,
        personal_finance_category: t.personal_finance_category || null
      }));
      return json({
        added: safe(combined.added),
        modified: safe(combined.modified),
        removed: combined.removed.map(t => ({ transaction_id: t.transaction_id })),
        has_more: pendingMore,
        cursor_updates: cursorUpdates
      });
    } catch (error) {
      return json({ error: "Could not retrieve Sandbox transactions", code: error.code || "SYNC_FAILED" }, 502);
    }
  }
  return json({ error: "Not found" }, 404);
}
export default {
  async fetch(request, env) {
    try {
      const response = await handle(request, env);
      const origin = request.headers.get("Origin");
      if (isAllowedOrigin(origin) && response.headers.get("Access-Control-Allow-Origin")) {
        const headers = new Headers(response.headers);
        headers.set("Access-Control-Allow-Origin", origin);
        headers.set("Vary", "Origin");
        return new Response(response.body, { status: response.status, statusText: response.statusText, headers });
      }
      return response;
    } catch {
      return new Response(JSON.stringify({ error: "Internal server error" }), {
        status: 500,
        headers: { "Content-Type": "application/json", "Cache-Control": "no-store" }
      });
    }
  }
};