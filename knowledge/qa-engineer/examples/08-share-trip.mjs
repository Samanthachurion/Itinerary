// "Share trip" end to end in real Chromium (Tess). Real index.html, share.js, app.js, i18n.js, store.js; Photon, Nominatim and
// Google are stand-ins (nothing goes to the real services). Screenshots go to $QA_SHOTS (default: the temp folder, qa-08).
// Specs: docs/design/share-trip.md (Wren; its test list is section 2 below), docs/design/share-trip-architecture.md (Vittorio).
// Sections: 1 the demo path (import the user's list -> grouped -> Share trip -> open as a travel buddy: new browser, then a
// browser that already has stops) | 2 Wren's test list, errors, long link, hostile text | 3 phones 390 and 320, light and dark,
// landscape and a 200% zoom stand-in | 4 Spanish | 5 keyboard, races and odd browsers.
// A line that starts with "KNOWN BUG" documents a defect that is still open: it is reported, not counted as a failure.
import os from "node:os";
import path from "node:path";
import vm from "node:vm";
import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync } from "node:fs";
import { serve, playwright, ok, done, ROOT } from "../../_tools/app.mjs";

const SHOTS = process.env.QA_SHOTS || path.join(os.tmpdir(), "qa-08");
mkdirSync(SHOTS, { recursive: true });
const shot = (page, name, o = {}) => page.screenshot({ path: path.join(SHOTS, name + ".png"), ...o });
const known = (cond, label, bugText) => { if (cond) ok(true, label); else console.log(`KNOWN BUG ${label}: ${bugText}`); };
const info = (s) => console.log("INFO " + s);
const section = (s) => console.log("\n--- " + s);

const { server, url } = await serve();
const browser = await playwright().chromium.launch();
const errors = [];

// ---------- stand-ins and helpers ----------
// About 20 places from the user's Italy list: Rome, Florence, Venice, Verona and Pisa, listed in mixed order, as a saved list is.
const PLACES = [
  ["Colosseo", "Roma", 41.8902, 12.4922, "Piazza del Colosseo", "00184"],
  ["Duomo di Firenze", "Firenze", 43.7731, 11.2560, "Piazza del Duomo", "50122", "Reservar la cúpula con antelación: ¡entrada a las 9:00, mañana! 🍝"],
  ["Ponte di Rialto", "Venezia", 45.4380, 12.3358, "Sestiere San Polo", "30125"],
  ["Fontana di Trevi", "Roma", 41.9009, 12.4833, "Piazza di Trevi", "00187"],
  ["Uffizi Galleries", "Firenze", 43.7678, 11.2553, "Piazzale degli Uffizi", "50122"],
  ["Arena di Verona", "Verona", 45.4390, 10.9944, "Piazza Bra", "37121"],
  ["Pantheon", "Roma", 41.8986, 12.4769, "Piazza della Rotonda", "00186"],
  ["Torre di Pisa", "Pisa", 43.7230, 10.3966, "Piazza del Duomo", "56126"],
  ["Basilica di Santa Maria in Trastevere", "Roma", 41.8896, 12.4698, "Piazza di Santa Maria in Trastevere", "00153", "Lleva una carta a san antonio"],
  ["Ponte Vecchio", "Firenze", 43.7680, 11.2531, "Ponte Vecchio", "50125"],
  ["Basilica di San Marco", "Venezia", 45.4345, 12.3397, "Piazza San Marco", "30124"],
  ["Bocca della Verità", "Roma", 41.8881, 12.4814, "Piazza Bocca della Verità", "00186"],
  ["Casa di Giulietta", "Verona", 45.4419, 10.9987, "Via Cappello", "37121"],
  ["Piazza Navona", "Roma", 41.8992, 12.4731, "Piazza Navona", "00186"],
  ["Piazzale Michelangelo", "Firenze", 43.7629, 11.2650, "Piazzale Michelangelo", "50125"],
  ["Palazzo Ducale", "Venezia", 45.4337, 12.3404, "Piazza San Marco", "30124"],
  ["Piazza dei Miracoli", "Pisa", 43.7229, 10.3940, "Piazza dei Miracoli", "56126"],
  ["Castel Sant'Angelo", "Roma", 41.9031, 12.4663, "Lungotevere Castello", "00193"],
  ["Foro Romano", "Roma", 41.8925, 12.4853, "Via della Salara Vecchia", "00186"],
  ["Galleria dell'Accademia", "Firenze", 43.7769, 11.2588, "Via Ricasoli", "50129"],
];
const CITIES = ["Roma", "Firenze", "Venezia", "Verona", "Pisa"];
const LIST = PLACES.map(([n, , , , , , note], i) => `${n}\n4.${5 + (i % 4)}(${100 + i * 37})\nTourist attraction\n${note || "Note"}\n\n`).join("\n");

async function stubServices(ctx, counters = {}) {
  await ctx.route("**googleapis**", (r) => r.abort());
  await ctx.route("**photon.komoot.io/**", (r) => {
    counters.photon = (counters.photon || 0) + 1;
    const q = (new URL(r.request().url()).searchParams.get("q") || "").toLowerCase();
    const hit = PLACES.filter((p) => q.startsWith(p[0].toLowerCase())).sort((a, b) => b[0].length - a[0].length)[0];
    if (!hit) return r.fulfill({ json: { features: [] } });
    const [name, city, lat, lon, street, postcode] = hit;
    r.fulfill({ json: { features: [{ properties: { countrycode: "IT", name, city, street, postcode, type: "house" }, geometry: { coordinates: [lon, lat] } }] } });
  });
  await ctx.route("**nominatim**", (r) => { counters.nominatim = (counters.nominatim || 0) + 1; r.fulfill({ json: [] }); });
  return counters;
}

const KEY = "italy-itinerary-stops";
const track = (page) => { page.on("pageerror", (e) => errors.push(e.message)); return page; };
// seed: an array = the saved trip before app.js runs (first load of this tab only); null = empty; undefined = leave storage alone.
async function open(ctx, seed, hash = "") {
  const page = track(await ctx.newPage());
  if (seed !== undefined) {
    await page.addInitScript(([k, v]) => { if (!sessionStorage.getItem("seeded")) { sessionStorage.setItem("seeded", "1"); if (v) localStorage.setItem(k, v); else localStorage.removeItem(k); } },
      [KEY, seed ? JSON.stringify(seed) : ""]);
  }
  await page.goto(url + "/" + hash);
  return page;
}
const mk = (name, city, lat, lng, added, extra = {}) => ({ id: "s" + added, name, note: "", address: name, formatted: name + ", " + city, city, lat, lng, added, ...extra });
const saved = (page) => page.evaluate((k) => JSON.parse(localStorage.getItem(k) || "[]"), KEY);
const fragmentOf = (page, stops) => page.evaluate(async (s) => (await ShareTrip.encode(s)).fragment, stops);
const noHScroll = (page) => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);
const focusId = (page) => page.evaluate(() => document.activeElement.id);
const hash = (page) => page.evaluate(() => location.hash);
const fingerprint = (page) => page.evaluate(() => [...document.querySelectorAll(".group")].map((g) => ({
  city: g.querySelector(".cityName").textContent,
  stops: [...g.querySelectorAll(".stop")].map((s) => [s.querySelector(".num").textContent, s.querySelector(".stopName").textContent,
    s.querySelector(".stopAddr").textContent, s.querySelector(".stopNote")?.textContent || ""]),
  hops: [...g.querySelectorAll(".hop")].map((h) => h.textContent),
})));
const openShareSheet = async (page, tap = false) => {
  await page[tap ? "tap" : "click"]("#shareBtn");
  await page.waitForFunction(() => !document.querySelector("#shareCopyBtn").disabled || !document.querySelector("#shareNotice").hidden);
};
const jlink = (obj) => "#trip=v1.j." + Buffer.from(JSON.stringify(obj)).toString("base64url");
const row = (name, lat, lng, city = "Roma", note = "") => [name, note, name + ", " + city, city, lat, lng];

const desk = await browser.newContext({ viewport: { width: 1280, height: 900 } });
await desk.grantPermissions(["clipboard-read", "clipboard-write"]);
const deskCounts = await stubServices(desk);

// =====================================================================================================================
section("1. Demo path: import the list, group by city, Share trip, open as a travel buddy");
// =====================================================================================================================
let sender = track(await desk.newPage());
await sender.goto(url + "/");
ok(await sender.isHidden("#shareBtn"), "empty trip: Share trip is hidden");
await sender.click("#importBox summary");
await sender.fill("#importText", LIST);
await sender.click("#importBtn");
await sender.waitForFunction(() => /^Added/.test(document.querySelector("#importMsg").textContent) && !document.querySelector("#importBtn").disabled, null, { timeout: 90000 });
ok((await sender.textContent("#importMsg")).startsWith("Added 20"), "all " + PLACES.length + " places imported: " + (await sender.textContent("#importMsg")));
ok((await sender.textContent("#summary")) === "20 stops in 5 cities", "summary: 20 stops in 5 cities");
const senderFp = await fingerprint(sender);
ok(senderFp.length === 5 && CITIES.every((c) => senderFp.some((g) => g.city === c)), "grouped into the 5 cities: " + senderFp.map((g) => g.city + " " + g.stops.length).join(", "));
const placesOf = (c) => PLACES.filter((p) => p[1] === c).map((p) => p[0]).sort().join("|");
ok(senderFp.every((g) => g.stops.map((s) => s[1]).sort().join("|") === placesOf(g.city)), "every stop sits in its own city");
ok(senderFp.find((g) => g.city === "Roma").stops[0][1] === "Colosseo" && senderFp.find((g) => g.city === "Firenze").stops[0][1] === "Duomo di Firenze", "each city starts from the stop added first");
ok(senderFp.flatMap((g) => g.stops).map((s) => s[0]).join() === Array.from({ length: 20 }, (_, i) => i + 1).join(), "numbered 1 to 20 across cities");
ok(senderFp.flatMap((g) => g.stops).some((s) => s[3] === "Lleva una carta a san antonio") && senderFp.flatMap((g) => g.stops).some((s) => s[3].startsWith("Reservar la cúpula con antelación: ¡entrada")), "Spanish notes (ñ, ú, ¡, emoji) are in the list");
await shot(sender, "01-demo-sender-grouped", { fullPage: true });

ok(await sender.isVisible("#shareBtn"), "Share trip shows once there are stops");
await openShareSheet(sender);
const deskLink = await sender.inputValue("#shareLink");
ok(deskLink.startsWith(url + "/#trip=v1."), "the link is this page's address plus #trip=v1.: " + deskLink.slice(0, 60) + "...");
ok(/^[A-Za-z0-9:/.#=_-]+$/.test(deskLink), "the link has only characters chat apps leave alone (no spaces, quotes, % or +)");
ok(await sender.isHidden("#shareNotice"), "the long-link notice is not shown for the 20-stop trip (" + deskLink.length + " characters)");
ok(await sender.isHidden("#shareSendBtn") && (await focusId(sender)) === "shareCopyBtn", "desktop: Copy link is the primary action and has focus; no Share...");
ok((await sender.textContent("#sharePrivacy")).trim() === "Anyone with the link can see these stops and notes." && (await sender.textContent("#shareSummary")) === "20 stops in 5 cities", "sheet shows the summary and the privacy line");
await shot(sender, "02-demo-share-sheet-desktop");
await sender.click("#shareCopyBtn");
await sender.waitForFunction(() => document.querySelector("#shareStatus").textContent === "Link copied");
ok((await sender.evaluate(() => navigator.clipboard.readText())) === deskLink, "Copy link: the clipboard holds exactly the link in the field");
await sender.click("#shareDone");

// Phone sender: same trip, Share... with a faked navigator.share
const phone = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
await phone.grantPermissions(["clipboard-read", "clipboard-write"]);
await stubServices(phone);
await phone.addInitScript(() => {
  window.__shared = [];
  navigator.share = (d) => { window.__shared.push(d); return window.__shareFail ? Promise.reject(new DOMException("denied", window.__shareFail)) : Promise.resolve(); };
});
const senderStops = await saved(sender);
let pp = await open(phone, senderStops);
await openShareSheet(pp, true);
ok((await focusId(pp)) === "shareSendBtn" && await pp.isVisible("#shareCopyBtn"), "phone: Share... is primary with focus, Copy link is the second button");
await pp.tap("#shareSendBtn");
const shared = await pp.evaluate(() => window.__shared[0]);
ok(shared && shared.title === "My Italy trip" && shared.text === "Here's my Italy trip — open it to get your own copy." && shared.url === deskLink, "navigator.share gets title, message and the same link the desktop made");
const phoneLink = shared.url;
await pp.evaluate(() => { window.__shareFail = "AbortError"; });
await pp.tap("#shareSendBtn");
await pp.waitForTimeout(150);
ok((await pp.textContent("#shareStatus")) === "", "cancelling the system share sheet is silent");
await pp.evaluate(() => { window.__shareFail = "NotAllowedError"; });
await pp.tap("#shareSendBtn");
await pp.waitForFunction(() => document.querySelector("#shareStatus").textContent === "Link copied");
ok((await pp.evaluate(() => navigator.clipboard.readText())) === phoneLink, "share refused for another reason: falls back to Copy link");
await shot(pp, "03-demo-share-sheet-phone");
await pp.close();

// The travel buddy: a NEW browser context (empty storage) opens the link
const buddyCounts = {};
const buddy = await browser.newContext({ viewport: { width: 1280, height: 900 } });
await stubServices(buddy, buddyCounts);
let bp = track(await buddy.newPage());
await bp.goto(phoneLink);
await bp.waitForFunction(() => document.querySelector("#tripStatus").textContent !== "");
ok((await bp.textContent("#tripStatus")) === "Loaded a shared trip: 20 stops in 5 cities. It's your own copy.", "buddy (empty trip): loaded at once with the status message");
ok(await bp.isHidden("#openDialog") && (await bp.getAttribute("#tripStatus", "role")) === "status", "no question asked; the message is in a role=status line");
const buddyFp = await fingerprint(bp);
ok(JSON.stringify(buddyFp) === JSON.stringify(senderFp), "same cities, same order, same numbers, names, addresses, notes and walking distances as the sender's list");
ok(buddyFp.flatMap((g) => g.stops).some((s) => s[3] === "Lleva una carta a san antonio") && buddyFp.flatMap((g) => g.stops).some((s) => s[3] === "Reservar la cúpula con antelación: ¡entrada a las 9:00, mañana! 🍝"), "the Spanish notes arrive letter for letter");
const buddyStops = await saved(bp);
ok(buddyStops.length === 20 && buddyStops.every((s) => /^[a-z0-9]+$/.test(s.id)) && new Set(buddyStops.map((s) => s.id)).size === 20, "20 stops saved with fresh, plain ids");
ok(buddyStops.every((s) => s.address === s.formatted), "saved address = the shared address");
ok(!(await bp.evaluate(() => localStorage.getItem("italy-itinerary-gmaps-key"))), "no Google key is copied to the buddy");
ok((buddyCounts.photon || 0) === 0 && !buddyCounts.nominatim, "opening needed no place search at all (no Photon or Nominatim calls)");
ok((await hash(bp)) === "" && (await bp.evaluate(() => location.href)) === url + "/", "address bar cleaned");
const back = await bp.goBack().catch(() => null);
ok(!bp.url().includes("#trip=") && !(back && back.url().includes("#trip=")), "Back does not return to the data link");
await bp.goto(url + "/");
await bp.reload();
ok((await bp.textContent("#summary")) === "20 stops in 5 cities" && (await bp.textContent("#tripStatus")) === "" && (await saved(bp)).length === 20, "reload keeps 20 stops and does not import again");
await shot(bp, "04-demo-buddy-opened", { fullPage: true });
await bp.close();

// A buddy that already has stops: two the same (one 44 m away, one with a different case), one 222 m away (a different place), one other city
const own = [mk("Colosseo", "Roma", 41.8902 + 0.0004, 12.4922, 1), mk("FONTANA DI TREVI", "Roma", 41.9009, 12.4833, 2), mk("Pantheon", "Roma", 41.8986 + 0.002, 12.4769, 3), mk("Maschio Angioino", "Napoli", 40.8387, 14.2527, 4)];
const mixed = await browser.newContext({ viewport: { width: 1280, height: 900 } });
const mixedCounts = await stubServices(mixed);
bp = await open(mixed, own, phoneLink.slice(url.length + 1));
await bp.waitForSelector("#openDialog[open]");
ok((await focusId(bp)) === "openAddBtn", "has stops: the sheet opens with focus on Add to my trip");
ok((await bp.textContent("#openTitle")) === "A shared trip" && (await bp.textContent("#openSummary")) === "20 stops in 5 cities: Roma, Firenze, Venezia and 2 more.", "sheet: summary and 'and 2 more'");
ok((await bp.textContent("#openYours")) === "You have 4 stops on this device.", "sheet: own count");
ok((await hash(bp)).startsWith("#trip=") && (await saved(bp)).length === 4, "nothing changed and the address is kept until a choice is made");
await shot(bp, "05-demo-open-choose-desktop");
await bp.click("#openReplaceBtn");
ok((await bp.textContent("#openConfirmBody")) === "Your 4 stops will be removed and replaced with the 20 from the shared trip. This can't be undone." && (await focusId(bp)) === "openConfirmCancel", "Replace asks first, with the right counts and focus on Cancel");
ok((await saved(bp)).length === 4, "nothing replaced yet");
await bp.click("#openConfirmCancel");
ok(await bp.isVisible("#openChoose") && (await focusId(bp)) === "openAddBtn" && (await saved(bp)).length === 4, "Cancel on the confirm step goes back, trip intact");
await bp.click("#openAddBtn");
ok((await bp.textContent("#tripStatus")) === "Added 18 stops from the shared trip. 2 were already in your trip.", "Add: 18 added, 2 already (same place within 100 m, any capitals)");
const afterAdd = await saved(bp);
ok(afterAdd.length === 22 && afterAdd.filter((s) => s.name === "Pantheon").length === 2, "22 stops: Pantheon 222 m away counts as a different place and is added; own stops untouched");
ok(afterAdd.slice(0, 4).map((s) => s.id).join() === "s1,s2,s3,s4" && afterAdd[0].lat === 41.8906, "own stops kept as they were");
ok((await bp.textContent("#summary")) === "22 stops in 6 cities" && (await hash(bp)) === "" && (await focusId(bp)) === "tripTitle", "Add: 22 stops in 6 cities, address cleaned, focus on the trip heading");
await bp.reload();
ok((await saved(bp)).length === 22 && (await bp.textContent("#tripStatus")) === "", "reload does not import again");
await bp.close();
bp = await open(mixed, undefined, phoneLink.slice(url.length + 1));
await bp.waitForSelector("#openDialog[open]");
await bp.click("#openAddBtn");
ok((await bp.textContent("#tripStatus")) === "Nothing new to add. All 20 stops were already in your trip." && (await saved(bp)).length === 22, "the same link again adds nothing (duplicate import)");
await bp.close();
bp = await open(mixed, undefined, phoneLink.slice(url.length + 1));
await bp.waitForSelector("#openDialog[open]");
await bp.click("#openReplaceBtn");
await bp.click("#openConfirmReplace");
ok((await bp.textContent("#tripStatus")) === "Your trip is now the shared trip: 20 stops in 5 cities." && (await saved(bp)).length === 20 && (await hash(bp)) === "" && (await focusId(bp)) === "tripTitle", "Replace: confirmed, 20 stops in 5 cities, address cleaned, focus on the trip heading");
ok(JSON.stringify(await fingerprint(bp)) === JSON.stringify(senderFp), "after Replace the list equals the sender's list");
await bp.close();
bp = await open(mixed, own.map((s, i) => mk(s.name, s.city, s.lat, s.lng, i + 1)), phoneLink.slice(url.length + 1));
await bp.waitForSelector("#openDialog[open]");
await bp.click("#openCancelBtn");
await bp.waitForFunction(() => location.hash === "");
ok((await saved(bp)).length === 4 && (await bp.textContent("#tripStatus")) === "" && (await bp.isHidden("#openDialog")), "Cancel: trip untouched, no message, address cleaned");
ok((await bp.evaluate(() => document.activeElement === document.querySelector(".topNav a, #accountBtn:not([hidden])"))), "Cancel: focus goes to the first control on the page");
await bp.close();
ok((mixedCounts.photon || 0) === 0, "Add, Replace and Cancel made no place searches");

// =====================================================================================================================
section("2. Wren's test list, errors, long link, hostile text");
// =====================================================================================================================
const STOPS = [mk("Colosseo", "Roma", 41.8902, 12.4922, 1), mk("Fontana di Trevi", "Roma", 41.9009, 12.4833, 2), mk("Duomo", "Firenze", 43.7731, 11.2560, 3)];
// 1 hidden / shown / hidden
let page = await open(desk, null);
ok(await page.isHidden("#shareBtn"), "[1] hidden on an empty trip");
await page.fill("#name", "Rialto");
await page.fill("#address", "Ponte di Rialto");
await page.evaluate((s) => { const x = s; stops.push(x); save(); render(); }, mk("Rialto", "Venezia", 45.438, 12.3358, 9));
ok(await page.isVisible("#shareBtn"), "[1] shown after one stop is added");
ok((await page.getAttribute("#shareBtn", "aria-haspopup")) === "dialog" && (await page.textContent("#shareBtn")).trim() === "Share trip", "[1] aria-haspopup=dialog, label 'Share trip'");
page.once("dialog", (d) => d.accept());
await page.click("#clear");
ok(await page.isHidden("#shareBtn"), "[1] hidden again after Clear all");
await page.close();

// 3 desktop copy: success announced, blocked clipboard, no clipboard object at all
page = await open(desk, STOPS);
await openShareSheet(page);
ok((await page.getAttribute("#shareStatus", "role")) === "status" && (await page.textContent("#shareStatus")) === "", "[3] the status line is present, role=status and empty on open");
const dl = await page.evaluate(() => [document.getElementById("shareDialog").getAttribute("aria-labelledby"), document.getElementById("shareDialog").getAttribute("aria-describedby")].map((v) => v.split(" ").every((id) => document.getElementById(id) !== null)));
ok(dl.every(Boolean), "[9] the sheet's aria-labelledby and aria-describedby point at real elements");
await page.click("#shareCopyBtn");
await page.waitForFunction(() => document.querySelector("#shareStatus").textContent === "Link copied");
ok((await page.textContent("#shareCopyBtn")) === "Copied", "[3] button says Copied");
await page.waitForTimeout(2300);
ok((await page.textContent("#shareCopyBtn")) === "Copy link" && (await page.textContent("#shareStatus")) === "Link copied", "[3] after 2 s the button is back to Copy link and the status line stays until the sheet closes");
await page.evaluate(() => { Object.defineProperty(navigator, "clipboard", { value: { writeText: () => Promise.reject(new Error("blocked")) }, configurable: true }); });
await page.click("#shareCopyBtn");
await page.waitForFunction(() => document.querySelector("#shareStatus").textContent.startsWith("Couldn't copy"));
ok((await page.textContent("#shareStatus")) === "Couldn't copy automatically. The link is selected; copy it now.", "[3] blocked clipboard: the failure message");
ok(await page.evaluate(() => { const f = document.getElementById("shareLink"); return document.activeElement === f && f.selectionStart === 0 && f.selectionEnd === f.value.length; }), "[3] blocked clipboard: the whole link is selected and focused");
await page.evaluate(() => { Object.defineProperty(navigator, "clipboard", { value: undefined, configurable: true }); });
await page.click("#shareCopyBtn");
await page.waitForFunction(() => document.querySelector("#shareStatus").className.includes("err"));
ok(true, "[3] no navigator.clipboard at all (insecure page): same fallback, no crash");
await page.click("#shareDone");
await page.close();

// 4 opening into an empty trip
const frag3 = await (async () => { const p = await open(desk, STOPS); const f = await fragmentOf(p, STOPS); await p.close(); return f; })();
page = await open(desk, null, frag3);
await page.waitForFunction(() => document.querySelector("#tripStatus").textContent !== "");
ok((await page.textContent("#tripStatus")).startsWith("Loaded a shared trip: 3 stops in 2 cities. It's your own copy."), "[4] empty trip: loads at once with the message");
await page.close();

// 6 reload while the sheet is open asks again; a second link while the sheet is open
page = await open(desk, own, frag3);
await page.waitForSelector("#openDialog[open]");
await page.reload();
await page.waitForSelector("#openDialog[open]");
ok((await saved(page)).length === 4, "[6] reload with the opening sheet open: it asks again, nothing lost");
await page.close();

page = await open(desk, own, frag3);
await page.waitForSelector("#openDialog[open]");
const other = jlink({ s: [row("Rialto", 45.438, 12.3358, "Venezia"), row("San Marco", 45.4345, 12.3397, "Venezia")] });
await page.evaluate((h) => { location.hash = h; }, other);
await page.waitForFunction(() => document.getElementById("openSummary").textContent.startsWith("2 stops in 1 city"));
await page.waitForTimeout(300);
ok(await page.evaluate(() => document.getElementById("openDialog").open && document.querySelectorAll("dialog[open]").length === 1), "second link while the sheet is open: the sheet now shows the new link, once");
const stillOpen = await page.evaluate(() => document.getElementById("openDialog").open);
known(stillOpen && (await hash(page)).startsWith("#trip="), "second link while the sheet is open: the address bar still holds the link (nothing cleaned before a choice)",
  "app.js closeOpenSheet() runs dialog.close() and sets openState; the dialog's async 'close' event then fires AFTER openState was set again, so the 'close' handler (app.js ~l.676) treats it as Cancel: it clears the address and moves focus away while the new sheet is still showing. Repro: with the opening sheet up, paste another #trip= link into the address bar (hashchange).");
let threw = false;
const errBefore = errors.length;
if (stillOpen) { await page.click("#openAddBtn").catch(() => { threw = true; }); await page.waitForTimeout(200); }
known(errors.length === errBefore && !threw && (await saved(page)).length === 4 + 2, "second link while the sheet is open: Add then works (4 + 2 stops)",
  "after the stale 'close' event openState is null, so clicking Add throws 'Cannot destructure property res of openState' (page error) and nothing is added. Same race for Replace/Cancel.");
const raceErrors = errors.splice(errBefore);
if (raceErrors.length) info("(the page error above is the known race, not counted again below: " + raceErrors[0] + ")");
await page.close();

// 5 Add counts exactly, 7 errors
const longCity = "W".repeat(100);
const errCases = [
  ["truncated (cut off)", "#trip=v1.z." + frag3.split(".z.")[1].slice(0, 40), "Couldn't open this trip", false],
  ["truncated plain", jlink({ s: [row("A", 41.9, 12.5)] }).slice(0, -6), "Couldn't open this trip", false],
  ["garbage", "#trip=v1.j.!!!!", "Couldn't open this trip", false],
  ["nothing after trip=", "#trip=", "Couldn't open this trip", false],
  ["not a trip", "#trip=hello", "Couldn't open this trip", false],
  ["empty trip", jlink({ s: [] }), "Nothing to open", false],
  ["only places outside Italy", jlink({ s: [row("Paris", 48.85, 2.35, "Paris"), row("Null Island", 0, 0, "X")] }), "Couldn't open this trip", false],
  ["201 stops (too many)", jlink({ s: Array.from({ length: 201 }, (_, i) => row("P" + i, 41.9 + i / 1e4, 12.5)) }), "Couldn't open this trip", false],
  ["over 100,000 characters", "#trip=v1.j." + "A".repeat(100001), "Couldn't open this trip", false],
  ["newer version v2", "#trip=v2.z.abc", "This link needs a newer app", true],
  ["newer packing letter", "#trip=v1.q.abc", "This link needs a newer app", true],
];
for (const [label, h, title, keeps] of errCases) {
  page = await open(desk, STOPS, h);
  await page.waitForSelector("#openDialog[open]");
  ok((await page.textContent("#openTitle")) === title, `[7] ${label}: sheet "${title}"`);
  ok((await saved(page)).map((s) => s.name).join() === "Colosseo,Fontana di Trevi,Duomo" && (await page.textContent("#summary")) === "3 stops in 2 cities", "     own trip untouched");
  ok(((await hash(page)).startsWith("#trip=")) === keeps, keeps ? "     newer link: the address keeps its data so Reload can open it" : "     address cleaned");
  if (keeps) {
    ok(await page.isVisible("#openErrReload") && await page.isVisible("#openErrCancel") && await page.isHidden("#openErrOk") && (await focusId(page)) === "openErrReload", "     Reload + Cancel, focus on Reload");
    if (label === "newer version v2") {
      await page.click("#openErrReload");
      await page.waitForSelector("#openDialog[open]");
      ok((await page.textContent("#openTitle")) === title && (await hash(page)).startsWith("#trip="), "     Reload: the page reloads and asks the same thing again (data kept in the address)");
    }
    await page.click("#openErrCancel");
  } else {
    ok((await focusId(page)) === "openErrOk" && (await page.getAttribute("#openDialog", "aria-describedby")) === "openErrorBody", "     focus on OK, body described");
    await page.keyboard.press("Escape");
  }
  await page.waitForFunction(() => location.hash === "");
  ok((await page.isHidden("#openDialog")) && (await hash(page)) === "", "     closing cleans the address (OK/Esc/Cancel)");
  await page.close();
}
// Partly unreadable: one good stop, one outside Italy
page = await open(desk, null, jlink({ s: [row("Colosseo", 41.8902, 12.4922, "Roma", "9:00"), row("Paris", 48.85, 2.35, "Paris")] }));
await page.waitForFunction(() => document.querySelector("#tripStatus").textContent !== "");
ok((await page.textContent("#tripStatus")) === "Loaded a shared trip: 1 stop in 1 city. It's your own copy. Opened 1 of 2 stops. Some couldn't be read.", "[7] one good and one unreadable stop: loads the good one and says so");
await page.close();
// Browser that cannot decompress
const noZip = await browser.newContext({ viewport: { width: 1280, height: 900 } });
await stubServices(noZip);
await noZip.addInitScript(() => { delete window.DecompressionStream; delete window.CompressionStream; });
page = await open(noZip, STOPS, frag3);
await page.waitForSelector("#openDialog[open]");
ok((await page.textContent("#openTitle")) === "Couldn't open this trip" && (await page.textContent("#openErrorBody")) === "This browser can't open shared trips. Update it or open the link in another browser.", "[7] compressed link in a browser without DecompressionStream: clear message, no crash");
await page.close();
page = await open(noZip, STOPS);
await openShareSheet(page);
const plain = await page.inputValue("#shareLink");
ok(plain.includes("#trip=v1.j."), "a browser without CompressionStream makes a plain (j) link: " + plain.length + " characters");
await page.close();
page = await open(desk, null, plain.slice(url.length + 1));
await page.waitForFunction(() => document.querySelector("#tripStatus").textContent !== "");
ok((await page.textContent("#summary")) === "3 stops in 2 cities", "a plain link opens in a normal browser");
await page.close();

// 10 The long link: 59 realistic stops, then unusually long trips
let seed = 42;
const WORDS = "reservar con antelación entrada a las nueve lleva agua y una carta para el almuerzo cerca de la plaza mañana por la tarde cola larga mejor temprano cena en el barrio comprar billetes online cuidado con los horarios cerrado lunes".split(" ");
const sentence = (len, i) => { let out = "", k = i * 7; while (out.length < len) { k = (k * 31 + 11) % 997; out += WORDS[k % WORDS.length] + " "; } return out.slice(0, len).trim(); };
const bigTrip = (n, noteLen, spanishHalf, random = false) => Array.from({ length: n }, (_, i) => {
  const c = CITIES[i % 5], base = { Roma: [41.89, 12.48], Firenze: [43.77, 11.25], Venezia: [45.43, 12.33], Verona: [45.44, 10.99], Pisa: [43.72, 10.4] }[c];
  const note = noteLen && !random ? sentence(noteLen, i) : noteLen ? Array.from({ length: noteLen }, (_, k) => { seed = (seed * 1103515245 + 12345) % 2147483648; return "abcdefghijklmnopqrstuvwxyzáéñ0123456789".charAt(seed % 39); }).join("").trim() : spanishHalf && i % 2 ? "Lleva una carta a san antonio, reservar con antelación " + i : "";
  return mk("Lugar número " + i + " " + c, c, base[0] + Math.sin(i * 7.3) * 0.02, base[1] + Math.cos(i * 5.1) * 0.02, 100 + i, { note, formatted: `Via dei Test ${i * 3 + 1}, 00${100 + i} ${c} RM, Italia` });
});
page = await open(desk, bigTrip(59, 0, true));
await openShareSheet(page);
const l59 = await page.inputValue("#shareLink");
info("59 stops, Spanish note on half: link is " + l59.length + " characters (Vittorio measured 3,034 for his data)");
ok(l59.length < 8000 && await page.isHidden("#shareNotice"), "[10] 59 stops: link under 8,000 characters and no long-link notice");
await page.click("#shareDone");
await page.close();
page = await open(desk, bigTrip(59, 120, false));
await openShareSheet(page);
const l59n = await page.inputValue("#shareLink");
info("59 stops, every stop with a 120-character note: " + l59n.length + " characters");
ok(l59n.length < 8000 && await page.isHidden("#shareNotice"), "[10] 59 stops, 120-character notes everywhere: still under the threshold");
await page.close();
const big = bigTrip(150, 260, false, true);
page = await open(desk, big);
await openShareSheet(page);
const lbig = await page.inputValue("#shareLink");
ok(lbig.length > 8000 && await page.isVisible("#shareNotice") && (await page.textContent("#shareNotice")).startsWith("This trip makes a long link. Some apps may cut it off."), "long link (" + lbig.length + " characters, 150 stops with 260 random characters of note each): the notice shows, above the buttons");
ok(await page.isEnabled("#shareCopyBtn") && await page.isVisible("#shareLinkBox") && (await page.evaluate(() => document.getElementById("shareNotice").getBoundingClientRect().bottom <= document.getElementById("shareActions").getBoundingClientRect().top)), "     the link is still usable and the notice sits above the buttons");
await shot(page, "06-long-link-notice");
await page.close();
page = await open(desk, null, lbig.slice(url.length + 1));
await page.waitForFunction(() => document.querySelector("#tripStatus").textContent !== "");
ok((await page.textContent("#summary")).startsWith("150 stops") && (await saved(page)).every((s, i) => s.note === big[i].note.trim()), "     the long link opens: all 150 stops with their long notes");
await page.close();
page = await open(desk, bigTrip(201, 0, false));
await openShareSheet(page);
ok((await page.textContent("#shareNotice")) === "Couldn't make a link for this trip. Try again." && await page.isHidden("#shareActions") && await page.isHidden("#shareLinkBox") && (await focusId(page)) === "shareDone", "201 stops: 'Couldn't make a link', no share/copy buttons, focus on Done");
await page.keyboard.press("Escape");
ok((await focusId(page)) === "shareBtn", "     Esc closes and focus returns to Share trip");
await openShareSheet(page);
await page.close();

// Hostile text, in the sender's trip and in a hand-made link
const evil = [mk("<img src=x onerror=window.__xss=1>", "<b id=evilcity>Roma</b>", 41.9, 12.5, 1, { note: "<script>window.__xss=2</script>", formatted: "\"><svg onload=window.__xss=3>" }),
  mk("A‮evil​ name\u0007", "Roma", 41.91, 12.5, 2, { note: "x".repeat(1500) }),
  mk("N".repeat(300), "Firenze", 43.77, 11.25, 3, { id: "\" onmouseover=window.__xss=4 x=\"" }),
  ...["Uno", "Due", "Tre"].map((c, i) => mk("S" + i, c, 45.4 + i * 0.1, 12.3, 4 + i))];
const evilSender = await open(desk, evil);
const evilFrag = await fragmentOf(evilSender, evil);
await evilSender.close();
for (const seed of [null, own]) {
  page = await open(desk, seed, evilFrag);
  if (seed) { await page.waitForSelector("#openDialog[open]"); ok((await page.textContent("#openSummary")).includes("<b id=evilcity>Roma</b>") && (await page.evaluate(() => !document.querySelector("#openDialog #evilcity, #openDialog img"))), "[hostile] opening sheet shows the city as text"); await page.click("#openAddBtn"); }
  else await page.waitForFunction(() => document.querySelector("#tripStatus").textContent !== "");
  await page.waitForTimeout(150);
  ok(!(await page.evaluate(() => window.__xss)) && (await page.locator("#groups img, #groups script, #groups svg, #evilcity, [onmouseover]").count()) === 0, `[hostile] ${seed ? "Add into a trip" : "empty trip"}: nothing runs, no injected elements`);
  ok((await page.textContent("#groups")).includes("<img src=x onerror=window.__xss=1>") && (await page.textContent("#groups")).includes("<script>window.__xss=2</script>"), "     name and note are visible as plain text");
  const sv = await saved(page);
  const clean = sv.find((s) => s.name.startsWith("A"));
  ok(clean && !/[‮​\u0007]/.test(clean.name) && clean.note.length === 1000 && sv.find((s) => s.name.startsWith("NNN")).name.length === 200, "     control and direction characters removed, name capped at 200, note at 1000");
  ok(sv.every((s) => /^[a-z0-9]+$/.test(s.id)) && (await page.$$eval("[data-id]", (e) => e.every((x) => /^[a-z0-9]+$/.test(x.dataset.id)))), "     ids come from the app, never from the link");
  ok(await noHScroll(page), "     a 200-character unbroken name does not make the page scroll sideways");
  await page.close();
}
page = await open(desk, null, jlink({ s: [["\"><img src=x onerror=window.__xss=5>", "<i>n</i>", "<u>a</u>", "<s>c</s>", 41.9, 12.5, "id", "\" onclick=1"], { name: "obj", lat: 41, lng: 12 }, "string", null, row("OK", 41.9, 12.51)] }));
await page.waitForFunction(() => document.querySelector("#tripStatus").textContent !== "");
ok(!(await page.evaluate(() => window.__xss)) && (await page.textContent("#groups")).includes("<img src=x onerror=window.__xss=5>") && (await saved(page)).length === 2, "[hostile] hand-made link: odd rows skipped, hostile text stays text");
await page.close();

// Sharing a trip with a stop that cannot travel, and a query string in the sender's address
page = await open(desk, [...STOPS, mk("Parigi", "Paris", 48.85, 2.35, 10), mk("Nowhere", "X", NaN, 12, 11)]);
await openShareSheet(page);
const lc = await page.inputValue("#shareLink");
const dec = await page.evaluate(async (l) => { const r = await ShareTrip.decode(l.slice(l.indexOf("#"))); return r.stops.length; }, lc);
ok(dec === 3, "stops outside Italy or without coordinates are left out of the link (3 of 5 travel)");
await page.close();
page = track(await desk.newPage());
await page.addInitScript((k) => localStorage.setItem(k, JSON.stringify([{ id: "q1", name: "Colosseo", note: "", address: "x", formatted: "Roma", city: "Roma", lat: 41.89, lng: 12.49, added: 1 }])), KEY);
await page.goto(url + "/?utm=1&x=%20y");
await openShareSheet(page);
const lq = await page.inputValue("#shareLink");
info("sender opened from /?utm=1&x=%20y: link is " + lq.slice(0, lq.indexOf("#") + 8));
known(!lq.includes("?"), "link carries only the page address, not the sender's query string", "ShareTrip.link() keeps whatever ?query the sender's page had (share.js link(): base.split('#')[0]). A leftover ?code=... from a sign-in redirect or tracking parameter would be sent to buddies. Low severity: build the link from location.origin + location.pathname.");
await page.close();

// =====================================================================================================================
section("3. Phones: 390 and 320, light and dark, landscape, 200% zoom stand-in");
// =====================================================================================================================
const longFrag = await (async () => {
  const p = await open(desk, null);
  const s = [mk("Colosseo", "Roma", 41.89, 12.49, 1), mk("Duomo", "Firenze", 43.77, 11.25, 2), mk("Rialto", "Venezia", 45.43, 12.33, 3),
    mk("Arena", "Verona", 45.44, 10.99, 4), mk("Torre", longCity, 43.72, 10.4, 5), mk("Piazza " + "z".repeat(60), "Pisa", 43.7, 10.4, 6)];
  const f = await fragmentOf(p, s); await p.close(); return f;
})();
const CONTRAST = `(sel) => {
  const el = document.querySelector(sel); if (!el) return null;
  const parse = (c) => { const m = c.match(/[\\d.]+/g).map(Number); return { r: m[0], g: m[1], b: m[2], a: m[3] ?? 1 }; };
  const lum = ({ r, g, b }) => { const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
  let bg = { r: 255, g: 255, b: 255, a: 1 }; const chain = []; for (let n = el; n; n = n.parentElement) chain.unshift(n);
  for (const n of chain) { const c = parse(getComputedStyle(n).backgroundColor); if (c.a > 0) bg = { r: c.r * c.a + bg.r * (1 - c.a), g: c.g * c.a + bg.g * (1 - c.a), b: c.b * c.a + bg.b * (1 - c.a), a: 1 }; }
  let fg = parse(getComputedStyle(el).color); fg = { r: fg.r * fg.a + bg.r * (1 - fg.a), g: fg.g * fg.a + bg.g * (1 - fg.a), b: fg.b * fg.a + bg.b * (1 - fg.a) };
  const [a, b] = [lum(fg), lum(bg)]; return +((Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05)).toFixed(2);
}`;
const geometry = (page, dlg) => page.evaluate(async (id) => {
  await Promise.all(document.getAnimations().map((a) => a.finished.catch(() => {})));  // let the sheet finish sliding up
  const d = document.getElementById(id), r = d.getBoundingClientRect();
  const shown = [...d.querySelectorAll("button, input, a")].filter((e) => e.getClientRects().length);
  return {
    inside: r.left >= 0 && r.right <= innerWidth + 0.5 && r.top >= 0 && r.bottom <= innerHeight + 0.5, rect: [r.left, r.top, r.right, r.bottom].map(Math.round),
    small: shown.map((e) => { const b = e.getBoundingClientRect(); return [e.id || e.textContent.trim(), Math.round(b.width), Math.round(b.height)]; }).filter(([, w, h]) => h < 44 || w < 44),
    dialogNoSideways: d.scrollWidth <= d.clientWidth, pageNoSideways: document.documentElement.scrollWidth <= innerWidth,
    scrolls: d.scrollHeight > d.clientHeight, vw: innerWidth, vh: innerHeight,
  };
}, dlg);
for (const width of [390, 320]) for (const scheme of ["light", "dark"]) {
  const tag = `${width}-${scheme}`;
  const ctx = await browser.newContext({ viewport: { width, height: 700 }, isMobile: true, hasTouch: true, colorScheme: scheme });
  await ctx.grantPermissions(["clipboard-read", "clipboard-write"]);
  await stubServices(ctx);
  await ctx.addInitScript(() => { navigator.share = () => Promise.resolve(); });
  const L = (s) => `${width} ${scheme}: ${s}`;

  page = await open(ctx, STOPS);
  const bodyBg = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
  ok(await noHScroll(page), L("no sideways scroll on the trip page"));
  const headBtns = await page.$$eval("#shareBtn, #clear", (b) => b.map((x) => { const r = x.getBoundingClientRect(); return [x.id, Math.round(r.width), Math.round(r.height), Math.round(r.right)]; }));
  ok(headBtns.every(([, w, h, right]) => w >= 44 && h >= 44 && right <= width), L("Share trip and Clear all are 44px+ and inside the screen: " + JSON.stringify(headBtns)));
  await page.tap("#shareBtn");
  await page.waitForFunction(() => !document.querySelector("#shareCopyBtn").disabled);
  let g = await geometry(page, "shareDialog");
  ok(g.inside, L("share sheet is inside the viewport " + JSON.stringify(g.rect)));
  ok(g.small.length === 0, L("share sheet targets are 44px+" + (g.small.length ? " (small: " + JSON.stringify(g.small) + ")" : "")));
  ok(g.dialogNoSideways && g.pageNoSideways, L("share sheet: no sideways scroll"));
  ok((await focusId(page)) === "shareSendBtn", L("focus lands on Share..."));
  const bottomGap = await page.evaluate(() => innerHeight - document.getElementById("shareDialog").getBoundingClientRect().bottom);
  ok(bottomGap >= 15 && bottomGap < 120, L("share sheet rests at the bottom with a margin (" + Math.round(bottomGap) + "px)"));
  const lf = await page.$eval("#shareLink", (f) => ({ size: parseFloat(getComputedStyle(f).fontSize), w: f.getBoundingClientRect().width }));
  ok(lf.size >= 16 && lf.w <= width - 32, L("link field is 16px+ and fits (" + Math.round(lf.w) + "px)"));
  await page.tap("#shareCopyBtn");
  await page.waitForFunction(() => document.querySelector("#shareStatus").textContent === "Link copied");
  const cStatus = await page.evaluate(`(${CONTRAST})("#shareStatus")`);
  const cPriv = await page.evaluate(`(${CONTRAST})("#sharePrivacy strong")`);
  const cExplain = await page.evaluate(`(${CONTRAST})("#shareDialog .muted")`);
  ok(cStatus >= 4.5 && cPriv >= 4.5 && cExplain >= 4.5, L(`contrast: status ${cStatus}, privacy line ${cPriv}, explanation ${cExplain} (need 4.5)`));
  await shot(page, `10-phone-${tag}-share`);
  await page.keyboard.press("Escape");
  await page.waitForFunction(() => !document.getElementById("shareDialog").open);
  ok((await focusId(page)) === "shareBtn", L("Esc closes the share sheet and focus returns to Share trip"));
  await page.close();

  // Share sheet with the long-link notice and the failure message, contrast of the notice
  page = await open(ctx, big);
  await openShareSheet(page, true);
  const cNotice = await page.evaluate(`(${CONTRAST})("#shareNotice")`);
  g = await geometry(page, "shareDialog");
  ok(cNotice >= 4.5 && g.inside && g.dialogNoSideways && g.small.length === 0, L(`long-link notice: contrast ${cNotice}, sheet inside the screen (${g.scrolls ? "scrolls inside" : "fits"}), targets 44px+`));
  await shot(page, `11-phone-${tag}-notice`);
  await page.close();

  // Opening sheet: choose
  page = await open(ctx, own, longFrag);
  await page.waitForSelector("#openDialog[open]");
  g = await geometry(page, "openDialog");
  ok(g.inside && g.dialogNoSideways && g.pageNoSideways, L("opening sheet (100-character city, 60-character unbroken name): inside the viewport, no sideways scroll " + JSON.stringify(g.rect)));
  ok(g.small.length === 0, L("opening sheet targets are 44px+" + (g.small.length ? " (small: " + JSON.stringify(g.small) + ")" : "")));
  ok((await focusId(page)) === "openAddBtn", L("focus on Add to my trip"));
  const hints = await page.$$eval("#openChoose button[aria-describedby]", (bs) => bs.map((b) => b.getAttribute("aria-describedby").split(" ").every((id) => document.getElementById(id)?.textContent.trim())));
  ok(hints.length === 2 && hints.every(Boolean), L("Add and Replace are described by real hint text"));
  const cHint = await page.evaluate(`(${CONTRAST})("#openAddHint")`);
  const cDanger = await page.evaluate(`(${CONTRAST})("#openReplaceBtn")`);
  const dangerBorder = await page.$eval("#openReplaceBtn", (b) => getComputedStyle(b).borderTopWidth);
  ok(cHint >= 4.5 && cDanger >= 4.5 && parseFloat(dangerBorder) >= 2, L(`contrast: hint ${cHint}, Replace ${cDanger}, Replace has a ${dangerBorder} outline (not colour alone)`));
  await shot(page, `12-phone-${tag}-open-choose`);
  await page.tap("#openReplaceBtn");
  g = await geometry(page, "openDialog");
  ok(g.inside && g.dialogNoSideways && g.small.length === 0 && (await focusId(page)) === "openConfirmCancel", L("confirm step: inside, 44px+, focus on Cancel"));
  const order = await page.$$eval("#openConfirm button", (b) => b.map((x) => x.id));
  ok(order.join() === "openConfirmCancel,openConfirmReplace", L("Cancel first, Replace after it (trailing)"));
  await shot(page, `13-phone-${tag}-open-confirm`);
  await page.keyboard.press("Escape");
  await page.waitForFunction(() => location.hash === "");
  ok((await saved(page)).length === 4 && (await page.evaluate(() => document.activeElement === document.querySelector(".topNav a, #accountBtn:not([hidden])"))), L("Esc on the confirm step cancels: trip intact, address cleaned, focus on the first control"));
  await page.close();

  // Errors
  for (const [h, name] of [["#trip=v1.j.zzz", "broken"], ["#trip=v2.z.abc", "newer"]]) {
    page = await open(ctx, STOPS, h);
    await page.waitForSelector("#openDialog[open]");
    g = await geometry(page, "openDialog");
    ok(g.inside && g.dialogNoSideways && g.small.length === 0, L(`${name} error sheet: inside, 44px+, no sideways scroll`));
    await shot(page, `14-phone-${tag}-error-${name}`);
    await page.close();
  }
  if (scheme === "dark") ok(/rgb\(\s*(\d+)/.test(bodyBg) && +bodyBg.match(/\d+/)[0] < 80, L("dark scheme really applied (page background " + bodyBg + ")"));
  await ctx.close();
}
// Landscape phones and a 200% zoom stand-in (a 320 phone at 200% zoom is a 160-195 CSS px viewport)
for (const [w, h, label] of [[667, 375, "landscape 667x375"], [568, 320, "landscape 568x320"], [195, 420, "200% zoom of a 390 phone (195x420)"]]) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, isMobile: true, hasTouch: true });
  await stubServices(ctx);
  page = await open(ctx, own, longFrag);
  await page.waitForSelector("#openDialog[open]");
  let g = await geometry(page, "openDialog");
  ok(g.inside && g.dialogNoSideways, `${label}: opening sheet fits the screen (${g.scrolls ? "scrolls inside" : "no scrolling needed"}), no sideways scroll`);
  const reach = async () => page.evaluate(async () => { const b = document.getElementById("openCancelBtn"); b.scrollIntoView({ block: "end" }); await new Promise((r) => setTimeout(r, 50)); const r = b.getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight + 0.5; });
  ok(await reach(), `${label}: the last button (Cancel) can be scrolled into view`);
  if (w < 300) info(`${label}: page itself ${g.pageNoSideways ? "does not scroll" : "scrolls"} sideways behind the sheet`);
  await shot(page, "15-" + label.replace(/[^a-z0-9]+/gi, "-"));
  await page.close();
  page = await open(ctx, STOPS);
  await openShareSheet(page, true);
  g = await geometry(page, "shareDialog");
  ok(g.inside && g.dialogNoSideways, `${label}: share sheet fits the screen (${g.scrolls ? "scrolls inside" : "no scrolling needed"}), no sideways scroll`);
  const reach2 = await page.evaluate(async () => { const b = document.getElementById("shareDone"); b.scrollIntoView({ block: "end" }); await new Promise((r) => setTimeout(r, 50)); const r = b.getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight + 0.5; });
  ok(reach2, `${label}: Done can be scrolled into view`);
  await page.close();
  await ctx.close();
}

// =====================================================================================================================
section("4. Spanish: every new string exists");
// =====================================================================================================================
const baseKeys = (() => {
  try {
    const src = execFileSync("git", ["-C", ROOT, "show", "1476c6f:i18n.js"], { encoding: "utf8" });
    return new Set(vm.runInNewContext(src + ";Object.keys(STRINGS.en)", { document: undefined }));
  } catch { return null; }
})();
const tables = await (async () => { const p = await open(desk, null); const r = await p.evaluate(() => ({ en: Object.keys(STRINGS.en), es: Object.keys(STRINGS.es), types: Object.fromEntries(Object.keys(STRINGS.en).map((k) => [k, typeof STRINGS.en[k]])) })); await p.close(); return r; })();
const newKeys = baseKeys ? tables.en.filter((k) => !baseKeys.has(k)) : tables.en.filter((k) => /^(share|open[A-Z]|replace)/.test(k) && k !== "openInGoogleMaps");
info(`${newKeys.length} new i18n keys (${baseKeys ? "diff against 1476c6f" : "by name, git not available"})`);
ok(newKeys.length >= 40, "found the new keys");
const missingEs = newKeys.filter((k) => !tables.es.includes(k));
ok(missingEs.length === 0, "every new key has a Spanish entry" + (missingEs.length ? " (missing: " + missingEs.join(", ") + ")" : ""));
const html = readFileSync(path.join(ROOT, "index.html"), "utf8");
const used = [...new Set([...html.matchAll(/data-i18n="([^"]+)"/g)].map((m) => m[1]))];
ok(used.every((k) => tables.en.includes(k)), "every data-i18n key in index.html exists in English");
ok(used.filter((k) => newKeys.includes(k)).every((k) => tables.es.includes(k)), "every new data-i18n key in index.html has Spanish");
page = await open(desk, null);
const spanish = await page.evaluate((keys) => {
  const out = {};
  for (const k of keys) {
    const en = STRINGS.en[k], es = STRINGS.es[k];
    const call = (v, n) => (typeof v === "function" ? v({ n, m: 20, names: "Roma, Firenze", summary: "3 paradas en 2 ciudades", stops: 3, cities: 2 }) : v);
    out[k] = [1, 2, 0].map((n) => { try { const e = call(en, n), s = call(es, n); return [typeof s === "string" && s.length > 0, s === e && !/^(OK|Cancelar)$/.test(k) && !/^openErrOk$/.test(k), /undefined|NaN|\[object|\{n\}|\{m\}/.test(String(s))]; } catch { return [false, false, true]; } });
  }
  return out;
}, newKeys);
const badEs = Object.entries(spanish).filter(([, r]) => r.some(([nonEmpty, sameAsEn, broken]) => !nonEmpty || broken)).map(([k]) => k);
ok(badEs.length === 0, "Spanish strings are non-empty and have no leftover placeholders for n = 0, 1, 2" + (badEs.length ? " (" + badEs.join(", ") + ")" : ""));
const untranslated = Object.entries(spanish).filter(([k, r]) => r.every(([, same]) => same) && k !== "openErrOk").map(([k]) => k);
ok(untranslated.length === 0, "no Spanish string is just a copy of the English" + (untranslated.length ? " (" + untranslated.join(", ") + ")" : ""));
const sp = await page.evaluate(() => ["shareBtn", "shareTitle", "shareSend", "shareCopy", "shareCopied", "openAdd", "openReplace", "replaceTitle", "replaceConfirm", "openErrReload"].map((k) => STRINGS.es[k]));
ok(sp.join("|") === "Compartir viaje|Comparte tu viaje|Compartir…|Copiar enlace|Enlace copiado|Añadir a mi viaje|Reemplazar mi viaje|¿Reemplazar tu viaje?|Reemplazar|Recargar", "key Spanish strings match Wren's table");
await page.close();
// The flow in Spanish (the language switch is not built yet, so LANG is set in the page)
page = await open(desk, own);
await page.evaluate(() => { LANG = "es"; applyText(); render(); });
await page.click("#shareBtn");
await page.waitForFunction(() => !document.querySelector("#shareCopyBtn").disabled);
const esSummaryMissing = !(await page.evaluate(() => "tripSummary" in STRINGS.es));
const esSheet = [await page.textContent("#shareTitle"), await page.textContent("#shareCopyBtn"), await page.textContent("#shareSummary"), (await page.textContent("#sharePrivacy")).trim().slice(0, 24)];
ok(esSheet[0] === "Comparte tu viaje" && esSheet[1] === "Copiar enlace" && esSheet[3] === "Cualquiera con el enlace", "Spanish share sheet: title, Copy link, privacy line: " + esSheet.join(" | "));
known(!esSummaryMissing, "Spanish has the trip summary words ({n} paradas en {m} ciudades) that the share sheet, the opening sheet and the result lines reuse", "i18n.js STRINGS.es has no tripSummary (the es table so far covers only the Agent Console and footer), so in Spanish the new sheets show \"20 stops in 5 cities\" inside Spanish sentences (e.g. \"Se cargó un viaje compartido: 20 stops in 5 cities. Es tu propia copia.\"). Not user-visible until the language switch is built (build plan step 1). Add es tripSummary (\"4 paradas en 3 ciudades\", 1: \"1 parada en 1 ciudad\").");
await page.click("#shareCopyBtn");
await page.waitForFunction(() => document.querySelector("#shareStatus").textContent === "Enlace copiado");
ok(true, "Spanish: 'Enlace copiado'");
await shot(page, "16-spanish-share");
await page.click("#shareDone");
await page.evaluate((f) => openShared(f), phoneLink.slice(url.length + 1));
await page.waitForSelector("#openDialog[open]");
const esOpen = [await page.textContent("#openTitle"), await page.textContent("#openSummary"), await page.textContent("#openYours")];
ok(esOpen[0] === "Un viaje compartido" && esOpen[1].endsWith(": Roma, Firenze, Venezia y 2 más.") && esOpen[2] === "Tienes 4 paradas en este dispositivo.", "Spanish opening sheet: " + esOpen.join(" | "));
await page.click("#openReplaceBtn");
ok((await page.textContent("#openConfirmTitle")) === "¿Reemplazar tu viaje?" && (await page.textContent("#openConfirmBody")).startsWith("Tus 4 paradas se eliminarán"), "Spanish confirm step");
await page.click("#openConfirmCancel");
await page.click("#openAddBtn");
ok((await page.textContent("#tripStatus")) === "Se añadieron 18 paradas del viaje compartido. 2 ya estaban en tu viaje.", "Spanish Add result: " + (await page.textContent("#tripStatus")));
await page.evaluate(() => openShared("#trip=v1.j.zzz"));
await page.waitForSelector("#openDialog[open]");
ok((await page.textContent("#openTitle")) === "No se pudo abrir este viaje" && (await page.textContent("#openErrOk")) === "OK", "Spanish error sheet");
await page.close();

// =====================================================================================================================
section("5. Keyboard, races and odd browsers");
// =====================================================================================================================
page = await open(desk, STOPS);
await page.focus("#shareBtn");
await page.keyboard.press("Enter");
await page.waitForFunction(() => !document.querySelector("#shareCopyBtn").disabled);
const tabs = [];
for (let i = 0; i < 6; i++) { tabs.push(await page.evaluate(() => (document.activeElement.closest("dialog") ? document.activeElement.id : "<outside the sheet: " + (document.activeElement.id || document.activeElement.tagName) + ">"))); await page.keyboard.press("Tab"); }
info("Tab order in the share sheet: " + tabs.join(" > "));
ok(tabs.slice(0, 3).join() === "shareCopyBtn,shareLink,shareDone" && tabs.every((t) => !t.includes("outside the sheet: shareBtn") && !/outside the sheet: (clear|name|address|addBtn)/.test(t)), "keyboard: Tab goes Copy link > Trip link > Done and never reaches the page behind");
await page.focus("#shareCopyBtn");
await page.keyboard.press("Enter");
await page.waitForFunction(() => document.querySelector("#shareStatus").textContent === "Link copied");
ok(true, "keyboard: Enter on Copy link copies it");
await page.keyboard.press("Escape");
ok((await focusId(page)) === "shareBtn", "keyboard: Esc closes, focus returns to Share trip");
await openShareSheet(page);
ok((await page.textContent("#shareStatus")) === "" && (await page.textContent("#shareCopyBtn")) === "Copy link", "reopening the sheet starts clean (status empty, button says Copy link)");
await page.click("#shareDone");
// Open and close before the link is built, then again
const errs0 = errors.length;
await page.evaluate(() => { document.getElementById("shareBtn").click(); document.getElementById("shareDialog").close(); });
await page.waitForTimeout(300);
ok(errors.length === errs0 && !(await page.evaluate(() => document.getElementById("shareDialog").open)), "closing the sheet before the link is ready: no error, stays closed");
await openShareSheet(page);
ok((await page.inputValue("#shareLink")).includes("#trip=v1.") && await page.isEnabled("#shareCopyBtn"), "and it opens fine afterwards");
await page.close();
// Desktop Safari-like: navigator.share exists but the pointer is a mouse
const dshare = await browser.newContext({ viewport: { width: 1280, height: 800 } });
await stubServices(dshare);
await dshare.addInitScript(() => { navigator.share = () => Promise.resolve(); });
page = await open(dshare, STOPS);
await openShareSheet(page);
ok(await page.isHidden("#shareSendBtn") && (await focusId(page)) === "shareCopyBtn" && !(await page.getAttribute("#shareCopyBtn", "class") || "").includes("secondary"), "navigator.share on a mouse device: still Copy link only, as the primary button");
await page.close();
// Phone without navigator.share
const noShare = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
await stubServices(noShare);
await noShare.addInitScript(() => { delete Navigator.prototype.share; delete navigator.share; });
page = await open(noShare, STOPS);
await openShareSheet(page, true);
ok(await page.isHidden("#shareSendBtn") && (await focusId(page)) === "shareCopyBtn", "phone without navigator.share: Copy link only");
await page.close();
// Google stand-in: opening a shared trip draws the stops on the map
const google = `window.__drawn={markers:[]};class B{extend(){}getCenter(){return{}}}
window.google={maps:{Map:class{setCenter(){}setZoom(){}getZoom(){return 5}fitBounds(){}panTo(){}},Marker:class{constructor(o){this.o=o;this.on=true;__drawn.markers.push(this)}addListener(){}setMap(m){if(!m)this.on=false}getPosition(){return this.o.position}},Polyline:class{setMap(){}},InfoWindow:class{setContent(){}open(){}},LatLngBounds:B,SymbolPath:{CIRCLE:0},importLibrary:async()=>{throw new Error("off")},Geocoder:class{geocode(r,cb){cb([],"ZERO_RESULTS")}}}};setTimeout(()=>initMap(),0);`;
const gctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
await gctx.addInitScript(() => localStorage.setItem("italy-itinerary-gmaps-key", "TEST-KEY"));
await gctx.route("**maps.googleapis.com/**", (r) => r.fulfill({ contentType: "text/javascript", body: google }));
await gctx.route("**photon.komoot.io/**", (r) => r.abort());
await gctx.route("**nominatim**", (r) => r.abort());
page = track(await gctx.newPage());
await page.goto(url + "/" + phoneLink.slice(url.length + 1));
await page.waitForFunction(() => window.__drawn && document.querySelector("#tripStatus").textContent !== "");
await page.waitForTimeout(200);
const markers = await page.evaluate(() => __drawn.markers.filter((m) => m.on).map((m) => m.o.label.text));
ok(markers.length === 20 && markers.join() === Array.from({ length: 20 }, (_, i) => String(i + 1)).join(), "with a (stand-in) Google map: the opened trip draws 20 numbered markers");
await page.close();
// The sender's own page is not changed by sharing
page = await open(desk, STOPS);
const before = await saved(page);
await openShareSheet(page);
await page.click("#shareDone");
ok(JSON.stringify(await saved(page)) === JSON.stringify(before) && (await hash(page)) === "", "sharing changes nothing in the sender's trip or address bar");
await page.close();

ok(errors.length === 0, "no page errors in the whole run" + (errors.length ? ": " + [...new Set(errors)].join("; ") : ""));
info("screenshots in " + SHOTS);
await browser.close(); server.close(); done();
