// The check every Agent Console function runs on EVERY request (docs/decisions.md):
// 1. read "Authorization: Bearer <Supabase access token>";
// 2. verify it with the Supabase Auth server (GET /auth/v1/user, what getUser(token) does);
// 3. read the caller's role from public.profiles AS THAT USER (publishable key, so Row Level Security applies);
// 4. allow only super_admin; refuse if Supabase can't be reached (fail closed, 503 auth_unavailable, not 401).
// Never trusts a role sent by the browser or found in user_metadata. Never uses the secret key.
// Based on knowledge/supabase-auth-engineer/examples/03-function-guard.mjs.

export function isSecretKey(k) {
  if (/^sb_secret_/i.test(k)) return true;
  const parts = String(k).split(".");
  if (parts.length === 3) {
    try { return JSON.parse(Buffer.from(parts[1], "base64url").toString("utf8")).role === "service_role"; } catch { return false; }
  }
  return false;
}

export async function requireRole(request, { url, publishableKey, role = "super_admin", fetch = globalThis.fetch, timeoutMs = 8000 }) {
  const deny = (status, error, code) => ({ ok: false, status, error, code });
  if (!url || !publishableKey) return deny(503, "Sign-in isn't set up on the server yet.", "not_set_up");
  if (isSecretKey(publishableKey)) return deny(503, "The server has a Supabase secret key. Replace it with the publishable key.", "secret_key");
  const auth = request.headers.get("authorization") || "";
  const token = auth.match(/^Bearer ([A-Za-z0-9._-]{10,4096})$/)?.[1];
  if (!token) return deny(401, "Sign in first.", "signed_out");
  const headers = { apikey: publishableKey, authorization: `Bearer ${token}` };
  const get = (u) => fetch(u, { headers, signal: AbortSignal.timeout(timeoutMs) }).catch(() => null);
  // Still fails closed, but says why: a token the Auth server refused (400/401/403) is "sign in again" (401);
  // no answer, a timeout, a 5xx, a 429, a 404 (wrong SUPABASE_URL) or an answer we can't read means "couldn't
  // check right now" (503 auth_unavailable), so the browser doesn't treat a Supabase outage as being signed out.
  const unavailable = () => deny(503, "Can't reach sign-in right now. Try again in a moment.", "auth_unavailable");
  const refused = (r) => [400, 401, 403].includes(r.status);

  const u = await get(`${url}/auth/v1/user`);
  if (!u) return unavailable();
  if (!u.ok) return refused(u) ? deny(401, "Your sign-in has expired. Sign in again.", "expired") : unavailable();
  const user = await u.json().catch(() => null);
  if (typeof user?.id !== "string" || !user.id) return unavailable();

  const p = await get(`${url}/rest/v1/profiles?select=role&id=eq.${encodeURIComponent(user.id)}`);
  if (!p) return unavailable();
  if (!p.ok) return p.status === 401 ? deny(401, "Your sign-in has expired. Sign in again.", "expired") : refused(p) ? deny(403, "Only an admin can use the Agent Console.", "not_admin") : unavailable();
  const rows = await p.json().catch(() => null);
  if (!Array.isArray(rows)) return unavailable();
  if (rows[0]?.role !== role) return deny(403, "Only an admin can use the Agent Console.", "not_admin");
  return { ok: true, user: { id: user.id, email: user.email || "" }, role };
}
