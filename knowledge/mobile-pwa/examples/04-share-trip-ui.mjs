// Proves the Share trip button and the "open a shared trip" flow in the real page (index.html + share.js + app.js):
// copy on desktop, the system share sheet on a phone, opening into an empty trip, Add / Replace / Cancel,
// broken and newer links, the address bar cleaned, hostile names shown as text, and 390 / 320 wide layouts.
import { serve, playwright, ok, done } from "../../_tools/app.mjs";
const { server, url } = await serve();
const browser = await playwright().chromium.launch();

const STOPS = [
  { id: "a1", name: "Colosseo", note: "9:00", address: "Roma", formatted: "Piazza del Colosseo, Roma", city: "Roma", lat: 41.8902, lng: 12.4922, added: 1 },
  { id: "a2", name: "Fontana di Trevi", note: "", address: "Roma", formatted: "Piazza di Trevi, Roma", city: "Roma", lat: 41.9009, lng: 12.4833, added: 2 },
  { id: "a3", name: "Duomo", note: "", address: "Firenze", formatted: "Piazza del Duomo, Firenze", city: "Firenze", lat: 43.7731, lng: 11.2560, added: 3 },
];
const OTHER = [{ id: "b1", name: "Rialto", note: "", address: "Venezia", formatted: "Ponte di Rialto, Venezia", city: "Venezia", lat: 45.438, lng: 12.3358, added: 1 }];
const KEY = "italy-itinerary-stops";
const NO_GOOGLE = (ctx) => Promise.all([ctx.route("**googleapis**", (r) => r.abort()), ctx.route("**photon.komoot.io**", (r) => r.abort()), ctx.route("**nominatim**", (r) => r.abort())]);

// A fresh page whose saved trip is `seed` before app.js runs. `hash` is the address fragment to open.
async function open(ctx, seed, hash = "") {
  const page = await ctx.newPage();
  await page.addInitScript(([k, v]) => { if (!sessionStorage.getItem("seeded")) { sessionStorage.setItem("seeded", "1"); if (v) localStorage.setItem(k, v); else localStorage.removeItem(k); } },
    [KEY, seed ? JSON.stringify(seed) : ""]);
  await page.goto(url + "/" + hash);
  return page;
}
const noHScroll = (page) => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);
const saved = (page) => page.evaluate((k) => JSON.parse(localStorage.getItem(k) || "[]"), KEY);
const fragmentOf = (page, stops) => page.evaluate(async (s) => (await ShareTrip.encode(s)).fragment, stops);

// ---------- Desktop: copy link ----------
const desk = await browser.newContext({ viewport: { width: 1280, height: 800 } });
await desk.grantPermissions(["clipboard-read", "clipboard-write"]);
await NO_GOOGLE(desk);
let page = await open(desk, null);
ok(await page.isHidden("#shareBtn"), "Share trip is hidden on an empty trip");
await page.close();

page = await open(desk, STOPS);
ok(await page.isVisible("#shareBtn"), "Share trip shows once the trip has stops");
await page.click("#shareBtn");
await page.waitForFunction(() => !document.querySelector("#shareCopyBtn").disabled);
const link = await page.inputValue("#shareLink");
ok(link.includes("#trip=v1."), "the Trip link field holds a #trip=v1 link");
ok(await page.isHidden("#shareSendBtn") && await page.isVisible("#shareCopyBtn"), "desktop: Copy link only, no Share...");
ok(await page.getAttribute("#shareStatus", "role") === "status" && (await page.textContent("#shareStatus")) === "", "status line is present and empty on open");
ok(await page.evaluate(() => document.activeElement.id) === "shareCopyBtn", "focus starts on the primary button");
await page.click("#shareCopyBtn");
await page.waitForFunction(() => document.querySelector("#shareStatus").textContent === "Link copied");
ok((await page.evaluate(() => navigator.clipboard.readText())) === link, "Link copied: the clipboard holds the link");
ok((await page.textContent("#shareCopyBtn")) === "Copied", "the button says Copied for a moment");
// Blocked clipboard: field gets selected and the failure line shows
await page.evaluate(() => { Object.defineProperty(navigator, "clipboard", { value: { writeText: () => Promise.reject(new Error("blocked")) }, configurable: true }); });
await page.click("#shareCopyBtn");
await page.waitForFunction(() => document.querySelector("#shareStatus").textContent.startsWith("Couldn't copy"));
ok(await page.evaluate(() => { const f = document.querySelector("#shareLink"); return document.activeElement === f && f.selectionStart === 0 && f.selectionEnd === f.value.length; }), "copy failed: the whole link is selected in the field");
await page.click("#shareDone");
ok(await page.evaluate(() => document.activeElement.id) === "shareBtn", "focus returns to Share trip when the sheet closes");
await page.evaluate((k) => { localStorage.setItem(k, "[]"); }, KEY);
page.once("dialog", (d) => d.accept());
await page.click("#clear");
ok(await page.isHidden("#shareBtn"), "Share trip hides again after Clear all");
await page.close();

// ---------- Phone: system share sheet ----------
const phone = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
await NO_GOOGLE(phone);
await phone.addInitScript(() => {
  window.__shared = [];
  navigator.share = (data) => { window.__shared.push(data); return window.__cancel ? Promise.reject(new DOMException("x", "AbortError")) : Promise.resolve(); };
});
page = await open(phone, STOPS);
await page.tap("#shareBtn");
await page.waitForFunction(() => !document.querySelector("#shareSendBtn").disabled);
ok(await page.isVisible("#shareSendBtn") && await page.isVisible("#shareCopyBtn"), "phone: Share... and Copy link both show");
ok(await page.evaluate(() => document.activeElement.id) === "shareSendBtn", "phone: focus starts on Share...");
const plink = await page.inputValue("#shareLink");
await page.tap("#shareSendBtn");
const shared = await page.evaluate(() => window.__shared[0]);
ok(shared && shared.url === plink && shared.title === "My Italy trip" && shared.text.includes("Italy trip"), "navigator.share gets the ready link, title and message");
await page.evaluate(() => { window.__cancel = true; });
await page.tap("#shareSendBtn");
await page.waitForTimeout(100);
ok((await page.textContent("#shareStatus")) === "", "cancelling the system sheet says nothing");
ok(await noHScroll(page), "390 wide: no horizontal scroll with the share sheet open");
const heights = await page.$$eval("#shareDialog button:not([hidden])", (bs) => bs.map((b) => b.getBoundingClientRect().height));
ok(heights.length >= 3 && heights.every((h) => h >= 44), "390 wide: every share button is at least 44px tall (" + heights.map(Math.round).join(",") + ")");
await page.close();

// ---------- Opening a link ----------
const frag = await (async () => { const p = await open(desk, STOPS); const f = await fragmentOf(p, STOPS); await p.close(); return f; })();

// Empty own trip: loads at once
page = await open(desk, null, frag);
await page.waitForFunction(() => document.querySelector("#tripStatus").textContent !== "");
ok((await page.textContent("#tripStatus")).startsWith("Loaded a shared trip: 3 stops in 2 cities."), "empty trip: loaded with a status message");
ok(await page.getAttribute("#tripStatus", "role") === "status", "the message sits in a role=status line");
ok((await page.textContent("#summary")) === "3 stops in 2 cities" && (await saved(page)).length === 3, "the stops are shown and saved");
ok(await page.evaluate(() => location.hash === "" && history.length >= 1), "address bar cleaned");
ok(await page.isHidden("#openDialog"), "no sheet for an empty trip");
await page.reload();
ok((await page.textContent("#summary")) === "3 stops in 2 cities" && (await page.textContent("#tripStatus")) === "", "reload shows the trip and does not reopen the link");
await page.close();

// Own trip with one duplicate: Add
const mine = [{ ...STOPS[0], id: "m1" }, { ...OTHER[0] }];
page = await open(desk, mine, frag);
await page.waitForSelector("#openDialog[open]");
ok(await page.evaluate(() => document.activeElement.id) === "openAddBtn", "the opening sheet focuses Add to my trip");
ok((await page.textContent("#openSummary")) === "3 stops in 2 cities: Roma, Firenze.", "summary and cities shown");
ok((await page.textContent("#openYours")) === "You have 2 stops on this device.", "own stop count shown");
ok(await page.evaluate(() => location.hash.startsWith("#trip=")), "address is not cleaned before the visitor chooses");
await page.click("#openAddBtn");
ok((await page.textContent("#tripStatus")) === "Added 2 stops from the shared trip. 1 was already in your trip.", "Add: counts, duplicate skipped");
ok((await saved(page)).length === 4 && (await page.evaluate(() => location.hash)) === "", "Add: saved 4 stops, address cleaned");
ok(await page.evaluate(() => document.activeElement.id) === "tripTitle", "focus goes to the trip heading");
await page.close();

// Replace with confirm; Cancel on the confirm step keeps the trip
page = await open(desk, mine, frag);
await page.waitForSelector("#openDialog[open]");
await page.click("#openReplaceBtn");
ok(await page.isVisible("#openConfirm") && (await page.textContent("#openConfirmTitle")) === "Replace your trip?" && (await page.getAttribute("#openDialog", "aria-labelledby")) === "openConfirmTitle", "Replace asks to confirm first");
ok((await saved(page)).length === 2, "nothing replaced yet");
ok(await page.evaluate(() => document.activeElement.id) === "openConfirmCancel", "confirm step focuses Cancel");
await page.click("#openConfirmCancel");
ok(await page.isVisible("#openChoose") && (await saved(page)).length === 2, "Cancel on the confirm step goes back with the trip intact");
await page.click("#openReplaceBtn");
await page.click("#openConfirmReplace");
ok((await page.textContent("#tripStatus")) === "Your trip is now the shared trip: 3 stops in 2 cities.", "Replace: message");
ok((await saved(page)).map((s) => s.name).join() === "Colosseo,Fontana di Trevi,Duomo", "Replace: the trip is the shared trip");
await page.close();

// Cancel and Esc
page = await open(desk, mine, frag);
await page.waitForSelector("#openDialog[open]");
await page.click("#openCancelBtn");
await page.waitForFunction(() => location.hash === "");
ok((await saved(page)).length === 2 && (await page.evaluate(() => location.hash)) === "" && (await page.textContent("#tripStatus")) === "", "Cancel: trip untouched, address cleaned, no message");
await page.close();
page = await open(desk, mine, frag);
await page.waitForSelector("#openDialog[open]");
await page.keyboard.press("Escape");
await page.waitForFunction(() => location.hash === "");   // the close event runs a moment later
ok(await page.isHidden("#openDialog") && (await saved(page)).length === 2 && (await page.evaluate(() => location.hash)) === "", "Esc works as Cancel");
await page.close();

// Reload while the sheet is open asks again
page = await open(desk, mine, frag);
await page.waitForSelector("#openDialog[open]");
await page.reload();
await page.waitForSelector("#openDialog[open]");
ok(true, "reloading with the sheet open asks again");
await page.close();

// Hashchange on an open page
page = await open(desk, null);
await page.evaluate((f) => { location.hash = f; }, frag);
await page.waitForFunction(() => document.querySelector("#summary").textContent === "3 stops in 2 cities");
ok(true, "a link pasted into an open page (hashchange) is opened too");
await page.close();

// Broken, newer, empty
const own = [...STOPS];
for (const [hash, title, keeps] of [["#trip=v1.z." + frag.split(".z.")[1].slice(0, 30), "Couldn't open this trip", false], ["#trip=v2.z.abc", "This link needs a newer app", true], ["#trip=v1.j." + Buffer.from('{"s":[]}').toString("base64url"), "Nothing to open", false]]) {
  page = await open(desk, own, hash);
  await page.waitForSelector("#openDialog[open]");
  ok((await page.textContent("#openTitle")) === title, "error sheet: " + title);
  ok((await saved(page)).length === 3, "  own trip untouched");
  ok((await page.evaluate(() => location.hash.startsWith("#trip="))) === keeps, keeps ? "  newer link keeps its data in the address for Reload" : "  address cleaned");
  if (keeps) {
    ok(await page.isVisible("#openErrReload") && await page.isVisible("#openErrCancel") && await page.isHidden("#openErrOk"), "  Reload and Cancel shown");
    await page.click("#openErrCancel");
    await page.waitForFunction(() => location.hash === "");
    ok((await page.evaluate(() => location.hash)) === "", "  Cancel cleans the address");
  } else {
    ok(await page.evaluate(() => document.activeElement.id) === "openErrOk", "  focus on OK");
    await page.click("#openErrOk");
  }
  await page.close();
}

// Hostile names are shown as text
const evil = [{ ...OTHER[0], id: "e1", name: "<img src=x onerror=window.__xss=1>", city: "<b id=evilcity>Roma</b>", note: "<script>window.__xss=2</script>", added: 1 },
  ...["Uno", "Due", "Tre", "Quattro"].map((c, i) => ({ ...OTHER[0], id: "e" + (i + 2), name: "S" + i, city: c, lat: 45.4 + i * 0.1, added: i + 2 }))];
const evilFrag = await (async () => { const p = await open(desk, null); const f = await fragmentOf(p, evil); await p.close(); return f; })();
page = await open(desk, mine, evilFrag);
await page.waitForSelector("#openDialog[open]");
ok((await page.textContent("#openSummary")).includes("<b id=evilcity>Roma</b>") && (await page.textContent("#openSummary")).endsWith("and 2 more."), "cities shown as text, three then 'and 2 more'");
await page.click("#openAddBtn");
ok((await page.locator("#groups img, #groups script, #evilcity, #openDialog img").count()) === 0 && !(await page.evaluate(() => window.__xss)), "hostile name, city and note stay text");
ok((await page.textContent("#groups")).includes("<img src=x onerror=window.__xss=1>"), "the hostile name is visible as text in the list");
await page.close();

// A save that fails says the copy is only in memory
page = await open(desk, null);
await page.evaluate(() => { Storage.prototype.setItem = () => { throw new Error("full"); }; });
await page.evaluate((f) => { location.hash = f; }, frag);
await page.waitForFunction(() => document.querySelector("#tripStatus").textContent !== "");
ok((await page.textContent("#tripStatus")).includes("couldn't save") && (await page.textContent("#summary")) === "3 stops in 2 cities", "failed save: trip shown, message says it is only in memory");
await page.close();

// ---------- Narrow phones: both sheets at 390 and 320 ----------
for (const width of [390, 320]) {
  const ctx = await browser.newContext({ viewport: { width, height: 700 }, isMobile: true, hasTouch: true });
  await NO_GOOGLE(ctx);
  page = await open(ctx, STOPS);
  ok(await noHScroll(page), width + " wide: no horizontal scroll on the page");
  await page.tap("#shareBtn");
  await page.waitForFunction(() => !document.querySelector("#shareCopyBtn").disabled);
  ok(await noHScroll(page), width + " wide: no horizontal scroll with the share sheet");
  const box = await page.$eval("#shareLink", (f) => ({ w: f.getBoundingClientRect().width, size: parseFloat(getComputedStyle(f).fontSize) }));
  ok(box.size >= 16 && box.w <= width, width + " wide: link field is 16px+ and fits (" + Math.round(box.w) + "px)");
  await page.close();

  page = await open(ctx, mine, frag);
  await page.waitForSelector("#openDialog[open]");
  ok(await noHScroll(page), width + " wide: no horizontal scroll with the opening sheet");
  const hs = await page.$$eval("#openChoose button", (bs) => bs.map((b) => b.getBoundingClientRect().height));
  ok(hs.length === 3 && hs.every((h) => h >= 44), width + " wide: opening-sheet buttons are 44px+ (" + hs.map(Math.round).join(",") + ")");
  const reach = await page.evaluate(() => { const d = document.querySelector("#openDialog"); return d.scrollHeight >= d.clientHeight && getComputedStyle(d).overflowY !== "visible" || d.getBoundingClientRect().bottom <= innerHeight; });
  ok(reach, width + " wide: the sheet fits or scrolls inside itself");
  await page.close();
  await ctx.close();
}

await browser.close(); server.close(); done();
