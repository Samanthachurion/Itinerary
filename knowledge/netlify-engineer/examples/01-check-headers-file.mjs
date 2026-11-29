// Parses 01-_headers with the rules from the Netlify docs (path lines, then indented "Name: value" lines,
// '#' comments) and checks this site's requirements. Catches the common mistake of un-indented headers.
import { readFileSync } from "node:fs";
import { ok, done } from "../../_tools/app.mjs";
const lines = readFileSync(new URL("./01-_headers", import.meta.url), "utf8").split("\n");
const rules = []; let current = null, problems = [];
lines.forEach((line, i) => {
  if (!line.trim() || line.trim().startsWith("#")) return;
  if (/^\S/.test(line)) { current = { path: line.trim(), headers: {} }; rules.push(current); return; }
  const m = line.match(/^\s+([A-Za-z0-9-]+):\s+(.+)$/);
  if (!m || !current) problems.push(`line ${i + 1}: ${line}`); else current.headers[m[1].toLowerCase()] = m[2];
});
const rule = (p) => rules.find((r) => r.path === p)?.headers || {};
ok(problems.length === 0, "every header line is indented under a path " + problems.join("; "));
ok(rules.every((r) => r.path.startsWith("/")), "every path starts with /");
const csp = rule("/*")["content-security-policy"] || "";
ok(csp.includes("https://maps.googleapis.com") && csp.includes("https://photon.komoot.io") && csp.includes("https://nominatim.openstreetmap.org"), "CSP allows Google Maps, Photon and Nominatim");
ok(csp.includes("frame-ancestors 'none'"), "framing blocked (only works as a header, not a meta tag)");
ok(rule("/sw.js")["cache-control"] === "no-cache", "service worker isn't cached");
const reserved = ["content-length", "content-encoding", "date", "location", "set-cookie", "server"];
ok(rules.every((r) => Object.keys(r.headers).every((h) => !reserved.includes(h))), "no reserved header names (Netlify ignores them)");
done();
