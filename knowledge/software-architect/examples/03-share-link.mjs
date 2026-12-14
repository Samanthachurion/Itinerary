// Tests share.js, the "Share trip" link core: round trip of a 59-place trip (the size of the user's list),
// link length, Spanish and accented text, hostile strings, cut-off and damaged links, versions, limits,
// coordinates outside Italy, merge duplicates, and reading/clearing the address bar.
// Runs the real share.js in Node, then in headless Chromium (links made in one must open in the other).
import { readFileSync } from "node:fs";
import path from "node:path";
import { ok, done, ROOT, serve, playwright } from "../../_tools/app.mjs";

const SRC = readFileSync(path.join(ROOT, "share.js"), "utf8");

// Loads share.js with its own location/history (and, optionally, without CompressionStream).
function load({ hash = "", zip = true } = {}) {
  const calls = [];
  const location = { hash, pathname: "/", search: "", href: "https://itineraryit.netlify.app/" + hash };
  const history = { state: null, replaceState: (s, t, u) => { calls.push(u); location.hash = ""; } };
  const fn = new Function("window", "location", "history", "CompressionStream", "DecompressionStream", SRC + "\nreturn ShareTrip;");
  const api = fn({}, location, history, zip ? CompressionStream : undefined, zip ? DecompressionStream : undefined);
  return { api, location, calls };
}

// A trip shaped like the user's Google Maps list: 59 places in Rome, Florence, Pisa, Verona, Venice,
// the Belluno area and Cinque Terre, with Google-style addresses and a note on about half of them.
const PLACES = [
  ["Roma", "00184", 41.8902, 12.4922, ["Colosseo|Piazza del Colosseo, 1|Entradas a las 9:00, llevar DNI", "Foro Romano|Via della Salaria Vecchia, 5/6|", "Palatino|Via di San Gregorio, 30|Mismo billete que el Coliseo", "Pantheon|Piazza della Rotonda|Gratis antes de las 10", "Fontana di Trevi|Piazza di Trevi|Ir temprano, hay mucha gente", "Piazza Navona|Piazza Navona|", "Musei Vaticani|Viale Vaticano|Reserva 08:30 – código VX7Q", "Basilica di San Pietro|Piazza San Pietro|Hombros cubiertos", "Castel Sant'Angelo|Lungotevere Castello, 50|", "Trastevere|Piazza di Santa Maria in Trastevere|Cena en Da Enzo al 29", "Campo de' Fiori|Piazza Campo de' Fiori|Mercado por la mañana", "Scalinata di Trinità dei Monti|Piazza di Spagna|", "Galleria Borghese|Piazzale Scipione Borghese, 5|Reservado 11:00, llegar 30 min antes", "Giardino degli Aranci|Piazza Pietro D'Illiria|Atardecer"]],
  ["Firenze", "50122", 43.7731, 11.2560, ["Cattedrale di Santa Maria del Fiore|Piazza del Duomo|Subir a la cúpula: 10:15", "Galleria degli Uffizi|Piazzale degli Uffizi, 6|Cerrado los lunes", "Ponte Vecchio|Ponte Vecchio|", "Galleria dell'Accademia|Via Ricasoli, 58/60|El David", "Palazzo Pitti|Piazza de' Pitti, 1|", "Giardino di Boboli|Piazza de' Pitti, 1|Con el mismo billete", "Piazzale Michelangelo|Piazzale Michelangelo|Atardecer, subir andando", "Mercato Centrale|Piazza del Mercato Centrale|Lampredotto", "Basilica di Santa Croce|Piazza di Santa Croce, 16|", "Palazzo Vecchio|Piazza della Signoria|", "All'Antico Vinaio|Via dei Neri, 74/R|Bocadillo, cola larga"]],
  ["Pisa", "56126", 43.7230, 10.3966, ["Torre di Pisa|Piazza del Duomo|Subida reservada 12:30", "Duomo di Pisa|Piazza del Duomo|", "Battistero di San Giovanni|Piazza del Duomo|"]],
  ["Verona", "37121", 45.4390, 10.9944, ["Arena di Verona|Piazza Bra, 1|Ópera el sábado 21:00", "Casa di Giulietta|Via Cappello, 23|", "Piazza delle Erbe|Piazza delle Erbe|", "Torre dei Lamberti|Via della Costa, 2|Vistas", "Castelvecchio|Corso Castelvecchio, 2|", "Ponte Pietra|Ponte Pietra|"]],
  ["Venezia", "30124", 45.4340, 12.3388, ["Basilica di San Marco|Piazza San Marco, 328|Reservar la entrada sin cola", "Palazzo Ducale|Piazza San Marco, 1|Itinerarios secretos 10:20", "Ponte di Rialto|Sestiere San Polo|", "Ponte dei Sospiri|Piazza San Marco, 1|", "Gallerie dell'Accademia|Campo della Carità, 1050|", "Peggy Guggenheim Collection|Dorsoduro, 701-704|Cerrado los martes", "Libreria Acqua Alta|Calle Longa Santa Maria Formosa, 5176/B|", "Basilica di Santa Maria della Salute|Dorsoduro, 1|", "Mercato di Rialto|Campo de la Pescaria|Por la mañana", "Burano|Burano|Vaporetto 12 desde Fondamente Nove", "T Fondaco dei Tedeschi|Calle del Fontego dei Tedeschi|Terraza: reservar hora gratis"]],
  ["Belluno", "32100", 46.1425, 12.2167, ["Piazza dei Martiri|Piazza dei Martiri|", "Lago di Braies|Lago di Braies, Braies BZ|Aparcar antes de las 9", "Tre Cime di Lavaredo|Rifugio Auronzo, Auronzo di Cadore BL|Peaje de la carretera", "Cortina d'Ampezzo|Corso Italia, Cortina d'Ampezzo BL|", "Lago di Sorapis|Passo Tre Croci, Cortina d'Ampezzo BL|Ruta 215, 4 h ida y vuelta", "Passo Giau|Passo Giau, Colle Santa Lucia BL|"]],
  ["Riomaggiore", "19017", 44.0995, 9.7377, ["Riomaggiore|Via Colombo|", "Manarola|Via Renato Birolli, Manarola SP|Foto al atardecer", "Corniglia|Corniglia SP|365 escalones desde la estación", "Vernazza|Piazza Marconi, Vernazza SP|", "Monterosso al Mare|Via Fegina, Monterosso al Mare SP|Playa", "Sentiero Azzurro|Sentiero Azzurro, Vernazza SP|Comprar Cinque Terre Card", "Via dell'Amore|Via dell'Amore, Riomaggiore SP|Reservar franja horaria", "Portovenere|Calata Doria, Portovenere SP|Barco desde Monterosso"]],
];
const T0 = Date.UTC(2026, 10, 2);
let seed = 7;
const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;  // seeded, so lengths are repeatable
let n = 0;
const TRIP = PLACES.flatMap(([city, cap, lat, lng, list]) => list.map((row, i) => {
  const [name, street, note] = row.split("|");
  n++;
  return { id: "id" + n, name, note, address: `${name}, ${street}`, formatted: `${street}, ${cap} ${city} ${city.slice(0, 2).toUpperCase()}, Italia`,
    city, lat: +(lat + (rnd() - 0.5) * 0.04).toFixed(7), lng: +(lng + (rnd() - 0.5) * 0.04).toFixed(7), added: T0 + n * 60000 };
}));
ok(TRIP.length === 59, "test trip has 59 places, like the user's list");

const { api: S } = load();
const pick = (s) => [s.name, s.note, s.formatted, s.city, +s.lat.toFixed(5), +s.lng.toFixed(5)].join("|");

// ---------- Round trip and size ----------
const t = performance.now();
const enc = await S.encode(TRIP);
const ms = performance.now() - t;
const url = S.link(enc.fragment, "https://itineraryit.netlify.app/");
const dec = await S.decode(enc.fragment);
ok(enc.ok && enc.count === 59 && enc.fragment.startsWith("#trip=v1.z."), "59 stops encode, compressed");
ok(dec.ok && dec.stops.length === 59 && dec.skipped === 0, "59 stops decode");
ok(dec.stops.every((s, i) => pick(s) === pick(TRIP[i])), "every name, note, address, city and coordinate survives, in order");
ok(dec.stops.every((s) => s.address === s.formatted && Object.keys(s).sort().join() === "added,address,city,formatted,id,lat,lng,name,note"),
  "decoded stops have exactly the stored stop shape");
ok(new Set(dec.stops.map((s) => s.id)).size === 59 && dec.stops.every((s) => !s.id.startsWith("id")), "fresh ids; ids never come from the link");
ok(dec.stops.every((s, i) => i === 0 || s.added > dec.stops[i - 1].added), "added keeps the sender's order");
ok(dec.cities.join() === "Roma,Firenze,Pisa,Verona,Venezia,Belluno,Riomaggiore", "city names travel, in trip order");
ok(dec.firstDay === Math.floor((T0 + 60000) / 864e5), "the day the oldest stop was added travels (for the 30-day refresh later)");
const shuffled = [...TRIP].reverse();
ok((await S.encode(shuffled)).fragment === enc.fragment, "order comes from 'added', not from array position");

const { api: plainS } = load({ zip: false });
const plain = await plainS.encode(TRIP);
const plainUrl = S.link(plain.fragment, "https://itineraryit.netlify.app/");
ok(plain.ok && plain.fragment.startsWith("#trip=v1.j."), "without CompressionStream the link is plain base64url JSON");
ok((await S.decode(plain.fragment)).stops.map(pick).join() === dec.stops.map(pick).join(), "a plain link opens in a browser that can compress");
ok((await plainS.decode(enc.fragment)).error === "unsupported", "a compressed link in a browser that can't decompress says 'unsupported'");

const WORDS = "reserva entrada hotel cena tren billete museo cerrado lunes mañana tarde noche código pasaporte quedamos plaza puerta norte vaporetto barco cola gratis subir torre vistas".split(" ");
const note120 = () => { let x = ""; while (x.length < 110) x += WORDS[Math.floor(rnd() * WORDS.length)] + " " + Math.floor(rnd() * 100) + " "; return x.slice(0, 120); };
const heavy = TRIP.map((s) => ({ ...s, note: note120() }));
const heavyUrl = S.link((await S.encode(heavy)).fragment, "https://itineraryit.netlify.app/");
console.log(`  59 stops: compressed link ${url.length} chars, plain ${plainUrl.length} chars; every note 120 varied chars: ${heavyUrl.length} chars; encode ${ms.toFixed(1)} ms`);
ok(url.length < S.TOO_LONG && !S.isLong(url), `59-stop link (${url.length} chars) is under the ${S.TOO_LONG}-char notice`);
ok(heavyUrl.length < 16000, "59 stops with long notes still under 16 000 chars");
ok(ms < 200, "encoding is fast enough to build when the sheet opens");

// ---------- Text ----------
const words = { name: "Café Niño — Città della Pieve ñ ü 👨‍👩‍👧", note: "¿Reservar? Sí: «mañana» a las 9 · 東京 ✓", formatted: "Via dell'Àncora, 3, Città", city: "Forlì", lat: 43.2, lng: 12.1, added: 1 };
const w = (await S.decode((await S.encode([words])).fragment)).stops[0];
ok(w.name === words.name && w.note === words.note && w.formatted === words.formatted && w.city === "Forlì", "Spanish, Italian accents, emoji and CJK survive exactly");

const evil = { name: '<img src=x onerror=alert(1)>"\'&', note: "a\u0000b‮c⁦d​e\r\nf\tg", formatted: "x".repeat(5000), city: "  ", lat: 41.9, lng: 12.5, added: 1 };
const e = (await S.decode((await S.encode([evil])).fragment)).stops[0];
ok(e.name === evil.name, "markup in a name stays plain text (app.js shows it with esc()/textContent)");
ok(e.note === "a b c d e f g", "control characters, direction overrides and invisible marks become spaces");
ok(e.formatted.length === 300 && e.city === "Other", "long strings are capped; an empty city becomes 'Other'");
ok(Array.from((await S.decode((await S.encode([{ ...words, name: "😀".repeat(300) }])).fragment)).stops[0].name).length === 200, "caps count characters and never split an emoji");

// Links written by hand, as an attacker would.
const b64 = (s) => Buffer.from(s, "utf8").toString("base64url");
const hand = (obj) => "#trip=v1.j." + b64(typeof obj === "string" ? obj : JSON.stringify(obj));
const row = (over = {}) => Object.values({ name: "Colosseo", note: "", f: "Roma", c: "Roma", lat: 41.89, lng: 12.49, ...over });
const proto = await S.decode(hand('{"s":[["Colosseo","","Roma","Roma",41.89,12.49]],"__proto__":{"polluted":1}}'));
ok(proto.ok && ({}).polluted === undefined, "__proto__ in a link pollutes nothing");
const types = await S.decode(hand({ s: [row({ name: 42 }), row({ lat: "41.9" }), row({ note: { x: 1 } }), "nope", null, row()] }));
ok(types.ok && types.stops.length === 2 && types.skipped === 4 && types.stops[0].note === "", "wrong types are skipped or blanked, never trusted");

// ---------- Limits and coordinates ----------
const many = (k) => Array.from({ length: k }, (_, i) => ({ ...TRIP[i % 59], name: "P" + i, added: i }));
ok((await S.encode(many(200))).ok, "200 stops make a link");
ok((await S.encode(many(201))).error === "tooMany", "201 stops: encode says tooMany");
ok((await S.encode([])).error === "empty" && (await S.encode(null)).error === "empty", "nothing to share says empty");
ok((await S.decode(hand({ s: Array.from({ length: 201 }, () => row()) }))).error === "tooMany", "a link with 201 stops is refused");
ok((await S.decode(hand({ s: [] }))).error === "empty", "a link with no stops says empty");
const coords = await S.decode(hand({ s: [row(), row({ lat: 0, lng: 0 }), row({ lat: 48.9, lng: 2.35 }), row({ lat: 41.9, lng: 1e308 }), row({ lat: null })] }));
ok(coords.ok && coords.stops.length === 1 && coords.skipped === 4, "Paris, (0,0), huge and missing coordinates are skipped");
ok((await S.decode(hand({ s: [row({ lat: 0, lng: 0 })] }))).error === "broken", "a link where no stop is usable is 'broken'");
ok((await S.encode([{ ...TRIP[0], lat: NaN }, TRIP[1]])).skipped === 1, "the sender's link leaves out stops the receiver would reject");
const lamp = await S.decode(hand({ s: [row({ lat: 35.5, lng: 12.6 }), row({ lat: 47.09, lng: 11.6 }), row({ lat: 45.8, lng: 6.65 }), row({ lat: 40.1, lng: 18.52 })] }));
ok(lamp.stops.length === 4, "Lampedusa, Vetta d'Italia, Courmayeur and Otranto are inside the bounds");

// ---------- Damaged, cut-off and foreign links ----------
let cutOk = 0, cuts = 0;
for (let k = 12; k < enc.fragment.length; k += 23) { cuts++; if ((await S.decode(enc.fragment.slice(0, k))).error === "broken") cutOk++; }
for (let k = 12; k < plain.fragment.length; k += 41) { cuts++; if ((await S.decode(plain.fragment.slice(0, k))).error === "broken") cutOk++; }
ok(cutOk === cuts, `every cut-off link (${cuts} cut points) is 'broken': all or nothing, no half trips`);
let threw = 0, flips = 0;
for (let k = 11; k < enc.fragment.length; k += 13) {
  const c = enc.fragment[k] === "A" ? "B" : "A";
  try { const r = await S.decode(enc.fragment.slice(0, k) + c + enc.fragment.slice(k + 1)); if (r.ok && !r.stops.every((s) => s.name && Number.isFinite(s.lat))) threw++; flips++; } catch { threw++; }
}
ok(threw === 0, `${flips} single-character corruptions never throw and never give unchecked stops`);
const results = await Promise.all(["", "#trip=", "#trip=v1", "#trip=v1.z.", "#trip=v1.z.@@@", "#trip=v1.j.A", "#trip=hello", "#trip=v0.j." + b64("{}"),
  hand("not json"), hand("[1,2]"), hand('{"s":"x"}'), "#trip=v1.j." + Buffer.from([0xff, 0xfe, 0x7b]).toString("base64url"), 42, null]
  .map((f) => S.decode(f)));
ok(results.every((r) => r.ok === false && r.error === "broken"), "garbage, wrong shape, v0 and invalid UTF-8 are all 'broken'");
ok((await S.decode("#trip=v2.z.anything")).error === "newer" && (await S.decode("#trip=v13.q.whatever!")).error === "newer", "a higher version says 'newer', not 'broken'");
ok((await S.decode("#trip=v1.b.AAAA")).error === "newer", "an unknown packing in v1 says 'newer'");
ok((await S.decode("#trip=v1.j." + "A".repeat(100001))).error === "tooLong", "absurdly long links are refused before reading");
ok((await S.decode(enc.fragment.slice(1))).ok, "works with or without the leading '#'");

const bombBytes = new Uint8Array(await new Response(new Blob([" ".repeat(3e6)]).stream().pipeThrough(new CompressionStream("deflate-raw"))).arrayBuffer());
const bomb = "#trip=v1.z." + Buffer.from(bombBytes).toString("base64url");
ok(bomb.length < 6000 && (await S.decode(bomb)).error === "broken", `a ${bomb.length}-char link that expands to 3 MB is refused`);

// ---------- Merge ----------
const mine = [
  { id: "m1", name: "Fontana di Trevi", note: "mine", address: "", formatted: "", city: "Roma", lat: 41.90090, lng: 12.48330, added: 5e12 },
  { id: "m2", name: "Duomo", note: "", address: "", formatted: "", city: "Milano", lat: 45.4642, lng: 9.1900, added: 5e12 + 1 },
  null, { name: "broken entry" },
];
const inc = (await S.decode(hand({ s: [
  ["fontana di TREVI", "", "", "Roma", 41.9011, 12.4835],    // ~25 m away, different case
  ["Duomo", "", "", "Firenze", 43.7731, 11.2560],            // same name, 200+ km away: a different place
  ["Pantheon", "x", "", "Roma", 41.8986, 12.4769],
  ["Panthéon", "y", "", "Roma", 41.89865, 12.47695],         // repeat inside the link, accent differs
  ["Fontana di Trevi", "", "", "Roma", 41.9100, 12.4833],    // same name, 1 km away
] }))).stops;
const m = S.merge(mine, inc);
ok(m.added === 3 && m.skipped === 2, "merge: Trevi 25 m away and the repeated Pantheon skipped; Florence's Duomo and a Trevi 1 km away added");
ok(m.stops.slice(0, 4).every((s, i) => s === mine[i]), "merge keeps every existing entry untouched, even malformed ones");
ok(m.stops.slice(4).map((s) => s.name).join() === "Duomo,Pantheon,Fontana di Trevi", "added stops keep the link's order");
ok(m.stops.slice(4).every((s, i) => s.added > 5e12 + 1 + i), "added stops come after the existing ones");
const again = S.merge(m.stops, inc);
ok(again.added === 0 && again.skipped === 5 && again.stops.length === m.stops.length, "opening the same link twice adds nothing");
const clash = S.merge([{ ...TRIP[0], id: dec.stops[1].id, name: "Other place" }], dec.stops.slice(0, 3));
ok(new Set(clash.stops.map((s) => s.id)).size === 4, "an id clash with an existing stop gets a new id");
ok(S.merge(undefined, inc).added === 4 && S.merge(mine, undefined).added === 0, "merge copes with missing lists");

// ---------- The address bar ----------
const page = load({ hash: enc.fragment });
ok(page.api.pending() === enc.fragment, "the link is captured when share.js runs");
page.location.hash = "#somethingElse";
ok(page.api.pending() === enc.fragment, "it survives other code changing the address afterwards");
page.location.hash = enc.fragment;
page.api.clear();
ok(page.calls.join() === "/" && page.api.pending() === null, "clear() removes it with replaceState (path and query kept)");
const other = load({ hash: "#access_token=abc" });
other.api.clear();
ok(other.api.pending() === null && other.calls.length === 0, "a hash that isn't a trip is never read or removed");

// ---------- Real browser: Chromium ----------
const { server, url: base } = await serve();
const browser = await playwright().chromium.launch();
try {
  const tab = await browser.newPage();
  await tab.goto(`${base}/not-a-page${enc.fragment}`);
  await tab.addScriptTag({ path: path.join(ROOT, "share.js") });
  const r = await tab.evaluate(async ({ trip, fromNode }) => {
    const opened = await ShareTrip.decode(ShareTrip.pending());
    ShareTrip.clear();
    const made = await ShareTrip.encode(trip);
    const cut = await ShareTrip.decode(made.fragment.slice(0, -40));
    return { pendingOk: opened.ok && opened.stops.length === 59, hashGone: location.hash === "", made: made.fragment,
      fromNode: (await ShareTrip.decode(fromNode)).stops.length, cut: cut.error, global: typeof window.ShareTrip.merge };
  }, { trip: TRIP, fromNode: enc.fragment });
  ok(r.pendingOk && r.hashGone, "Chromium: opens the link from the address bar, then clears it");
  ok(r.fromNode === 59 && (await S.decode(r.made)).stops.map(pick).join() === dec.stops.map(pick).join(), "Chromium and Node read each other's compressed links");
  ok(r.cut === "broken" && r.global === "function", "Chromium: a cut-off link is 'broken'; window.ShareTrip is there for app.js");
} finally {
  await browser.close(); server.close();
}
done();
