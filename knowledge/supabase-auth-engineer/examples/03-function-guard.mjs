// The rule for every Netlify Function (docs/decisions.md): on EVERY request, verify the caller's Supabase
// access token with the Auth server, then read their role from public.profiles, and allow only super_admin.
// Uses only the project URL and the publishable key (never the secret key): the profile read runs as the
// user, so Row Level Security lets them read only their own row. fetch is injected, so this test uses
// stand-ins and never touches the network.
import { ok, done } from "../../_tools/app.mjs";

export async function requireRole(request, { url, publishableKey, role = "super_admin", fetch = globalThis.fetch }) {
  const deny = (status, error) => ({ ok: false, status, error });
  const auth = request.headers.get("authorization") || "";
  const token = auth.match(/^Bearer ([A-Za-z0-9._-]+)$/)?.[1];
  if (!token) return deny(401, "Sign in first.");
  const headers = { apikey: publishableKey, authorization: `Bearer ${token}` };
  // 1. Is the token real, unexpired and not signed out? Ask the Auth server (getUser does the same).
  const u = await fetch(`${url}/auth/v1/user`, { headers }).catch(() => null);
  if (!u || !u.ok) return deny(401, "Your sign-in has expired. Sign in again.");
  const user = await u.json();
  if (!user?.id) return deny(401, "Sign in first.");
  // 2. Role from the profiles table (never from user_metadata, which the user can edit).
  const p = await fetch(`${url}/rest/v1/profiles?select=role&id=eq.${encodeURIComponent(user.id)}`, { headers }).catch(() => null);
  const rows = p && p.ok ? await p.json() : [];
  if (rows[0]?.role !== role) return deny(403, "Only an admin can do this.");
  return { ok: true, user, role };
}

// ---- Tests with a stand-in Supabase ----
const URL_ = "https://testproj.supabase.co", KEY = "sb_publishable_test";
const users = { "tok-admin": { id: "a1", user_metadata: {} }, "tok-user": { id: "u1", user_metadata: { role: "super_admin" } } };
const roles = { a1: "super_admin", u1: "user" };
const calls = [];
const fakeFetch = async (u, { headers }) => {
  calls.push({ u, headers });
  const tok = headers.authorization.slice(7);
  if (headers.apikey !== KEY) return { ok: false, status: 401, json: async () => ({}) };
  if (u.endsWith("/auth/v1/user")) return users[tok] ? { ok: true, json: async () => users[tok] } : { ok: false, status: 401, json: async () => ({}) };
  const id = decodeURIComponent(u.split("id=eq.")[1]);
  return { ok: true, json: async () => (users[tok]?.id === id && roles[id] ? [{ role: roles[id] }] : []) }; // RLS: own row only
};
const req = (h) => new Request("https://itineraryit.netlify.app/.netlify/functions/x", { headers: h });
const opts = { url: URL_, publishableKey: KEY, fetch: fakeFetch };

ok((await requireRole(req({}), opts)).status === 401, "no token: 401");
ok((await requireRole(req({ authorization: "Bearer tok-expired" }), opts)).status === 401, "unknown or expired token: 401");
const u = await requireRole(req({ authorization: "Bearer tok-user" }), opts);
ok(u.status === 403, "signed-in user with role 'user': 403, even though their user_metadata claims super_admin");
const a = await requireRole(req({ authorization: "Bearer tok-admin" }), opts);
ok(a.ok && a.user.id === "a1", "super_admin: allowed");
ok(calls.every((c) => c.headers.apikey === KEY && !/secret|service_role/i.test(JSON.stringify(c.headers))), "only the publishable key is ever sent");
const failing = { ...opts, fetch: async () => { throw new TypeError("network down"); } };
ok((await requireRole(req({ authorization: "Bearer tok-admin" }), failing)).status === 401, "Supabase unreachable: denied (fails closed)");
done();
