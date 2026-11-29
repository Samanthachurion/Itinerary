// The current Netlify Functions format, run locally with Node's built-in Request/Response.
// Not used by this app (static site, Free plan), but this is what a function should look like if one is ever added
// (e.g. netlify/functions/health.mjs). Limits to remember: 60 s synchronous, 15 min background.
import { ok, done } from "../../_tools/app.mjs";

// --- netlify/functions/health.mjs ---
const handler = async (req, context) => {
  if (req.method !== "GET") return new Response("Method not allowed", { status: 405 });
  const key = globalThis.Netlify?.env?.get?.("GOOGLE_MAPS_SERVER_KEY");   // server-side secrets only; never sent to the browser
  return Response.json({ ok: true, hasServerKey: Boolean(key), time: new Date().toISOString() });
};
const config = { path: "/api/health" };
// -------------------------------------

const res = await handler(new Request("https://itineraryit.netlify.app/api/health"), {});
const body = await res.json();
ok(res.status === 200 && body.ok === true, "GET returns 200 with JSON");
ok(body.hasServerKey === false, "secrets come from Netlify.env (absent locally), never from the code");
ok((await handler(new Request("https://x/api/health", { method: "POST" }), {})).status === 405, "other methods are refused");
ok(config.path === "/api/health", "path set with export const config");
done();
