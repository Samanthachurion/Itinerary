// Proves the app's esc() (from app.js) neutralises XSS payloads in the places it is used:
// element text and double-quoted attributes. Payloads are the kind a pasted list or stop name could carry.
import { grab, ok, done } from "../../_tools/app.mjs";
const esc = new Function(grab("const esc =", "const fmtKm") + "; return esc;")();
const payloads = [
  `<img src=x onerror=alert(1)>`,
  `"><script>alert(1)</script>`,
  `' onmouseover='alert(1)`,
  `Caffè & "Gelato" <b>`,
];
for (const p of payloads) {
  const out = esc(p);
  ok(!/[<>"']/.test(out), `no raw < > " ' left in: ${JSON.stringify(p)} → ${out}`);
}
ok(esc("Sant'Andrea") === "Sant&#39;Andrea", "apostrophes are encoded (safe in quoted attributes)");
ok(esc(null) === "" && esc(undefined) === "", "null/undefined become empty strings, not 'null'");
ok(esc(12) === "12", "numbers are converted to text");
done();
