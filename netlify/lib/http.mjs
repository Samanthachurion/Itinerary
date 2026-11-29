// Small helpers shared by the Agent Console functions.

const HEADERS = {
  "content-type": "application/json; charset=utf-8",
  "cache-control": "no-store",
  "x-content-type-options": "nosniff",
};

export const json = (status, body) => new Response(JSON.stringify(body), { status, headers: HEADERS });
export const fail = (status, error, extra = {}) => json(status, { ok: false, error, ...extra });

// Reads a JSON body of at most `limit` bytes. Returns null if it isn't valid JSON.
export async function readJson(req, limit = 1_500_000) {
  const text = await req.text();
  if (text.length > limit) return null;
  try { return JSON.parse(text); } catch { return null; }
}
