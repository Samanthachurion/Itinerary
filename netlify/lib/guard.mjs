// The check every Agent Console function runs on EVERY request (docs/decisions.md):
// 1. read "Authorization: Bearer <Supabase access token>";
// 2. verify it with the Supabase Auth server (GET /auth/v1/user, what getUser(token) does);
// 3. read the caller's role from public.profiles AS THAT USER (publishable key, so Row Level Security applies);
// 4. allow only super_admin; refuse if Supabase can't be reached (fail closed).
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

  const u = await get(`${url}/auth/v1/user`);
  if (!u || !u.ok) return deny(401, "Your sign-in has expired. Sign in again.", "expired");
  const user = await u.json().catch(() => null);
  if (!user?.id) return deny(401, "Sign in first.", "signed_out");

  const p = await get(`${url}/rest/v1/profiles?select=role&id=eq.${encodeURIComponent(user.id)}`);
  const rows = p && p.ok ? await p.json().catch(() => []) : [];
  if (!Array.isArray(rows) || rows[0]?.role !== role) return deny(403, "Only an admin can use the Agent Console.", "not_admin");
  return { ok: true, user: { id: user.id, email: user.email || "" }, role };
}
