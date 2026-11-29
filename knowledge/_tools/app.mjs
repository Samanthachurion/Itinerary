// Helpers for the runnable examples in knowledge/*/examples.
// grab(): pull real functions out of app.js so examples test the code that ships.
// serve(): a tiny static server for the repo (or another folder), with optional extra headers.
import { readFileSync } from "node:fs";
import { readFile } from "node:fs/promises";
import http from "node:http";
import path from "node:path";
import { createRequire } from "node:module";

export const ROOT = new URL("../../", import.meta.url).pathname;
export const APP = readFileSync(path.join(ROOT, "app.js"), "utf8");
export const playwright = () => createRequire(import.meta.url)("playwright");

export function grab(startMarker, endMarker) {
  const a = APP.indexOf(startMarker), b = APP.indexOf(endMarker, a + 1);
  if (a < 0 || b < 0) throw new Error(`markers not found in app.js: ${startMarker} … ${endMarker}`);
  return APP.slice(a, b);
}

const TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json",
  ".webmanifest": "application/manifest+json", ".png": "image/png", ".svg": "image/svg+xml" };

// overrides: { "/sw.js": "/abs/path/to/file" } to serve extra files next to the app.
export function serve({ headers = {}, overrides = {} } = {}) {
  return new Promise((resolve) => {
    const server = http.createServer(async (req, res) => {
      let p = decodeURIComponent(new URL(req.url, "http://x").pathname);
      if (p.endsWith("/")) p += "index.html";
      const file = overrides[p] || path.join(ROOT, path.normalize(p));
      try {
        const body = await readFile(file);
        res.writeHead(200, { "content-type": TYPES[path.extname(file)] || "application/octet-stream", ...headers });
        res.end(body);
      } catch { res.writeHead(404); res.end("not found"); }
    });
    server.listen(0, "127.0.0.1", () => resolve({ server, url: `http://127.0.0.1:${server.address().port}` }));
  });
}

let failed = 0;
export const ok = (cond, label) => { console.log((cond ? "PASS " : "FAIL ") + label); if (!cond) { failed++; process.exitCode = 1; } };
export const done = () => console.log(failed ? `${failed} check(s) failed` : "all checks passed");
