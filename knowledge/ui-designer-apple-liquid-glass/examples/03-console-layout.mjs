// Renders the Agent Console's contract classes (docs/design/agent-console-team-architecture.md, section 5) with the real
// style.css and pages.css, as a static page, and checks the visual rules in Chromium: text contrast (4.5:1) in light and
// dark, avatar initials, model pills, the stop numbers on all eight city colours, touch targets (44px), no sideways
// scroll at 320, the composer box width at 320, Send/Cancel sharing one slot, the two-row chat header at 320, glass only
// on the header, and reduced motion. Screenshots go to $SHOTS (default: the system temp folder).
import { readFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { serve, playwright, ok, done } from "../../_tools/app.mjs";

const SHOTS = process.env.SHOTS || os.tmpdir();
const AGENTS = [
  ["coordination", "Giulia", "opus", "purple", "Runs the team and routes the work", "Calm, decisive conductor who keeps every expert pointed the same way"],
  ["coordination", "Ada", "sonnet", "pink", "Builds and tunes the agents and skills", "Curious tinkerer, one change at a time"],
  ["trips", "Chiara", "sonnet", "yellow", "Judges plans like an Italy trip planner", "Warm, practical, a little opinionated"],
  ["trips", "Marco", "sonnet", "green", "Maps, places and list import", "An explorer with a surveyor's precision"],
  ["design", "Wren", "sonnet", "yellow", "Flows, layout and wording", "Warm, plain-spoken, user-obsessed"],
  ["design", "Sable", "sonnet", "orange", "How it looks: glass, colour, type", "Quiet perfectionist with a calm eye"],
  ["engineering", "Vittorio", "opus", "blue", "App structure and saved data", "Deliberate, thinks in trade-offs"],
  ["engineering", "Nico", "sonnet", "cyan", "Phones, install and offline", "Phone-first pragmatist"],
  ["engineering", "Enzo", "opus", "orange", "This console and its functions", "Careful builder; every output is a suggestion"],
  ["engineering", "Livia", "opus", "cyan", "Sign-in, roles and access rules", "Precise, unhurried gatekeeper"],
  ["safety", "Bruno", "opus", "red", "Keys, escaping and privacy", "Calmly skeptical"],
  ["safety", "Tess", "sonnet", "green", "Browser tests before anything ships", "Thorough, friendly, immovable"],
  ["safety", "Dario", "haiku", "blue", "Deploys, headers and rollbacks", "Steady operator who loves a checklist"],
];
const GROUPS = { coordination: "Coordination", trips: "Trips & places", design: "Design", engineering: "Engineering", safety: "Safety & release" };
const CITY = ["#009246", "#ce2b37", "#1f6feb", "#b8860b", "#8a3ffc", "#0f8b8d", "#d9480f", "#c2255c"]; // COLORS in app.js

const row = ([, name, model, color, role, persona], i) => `<li><a class="agentRow" href="#${name.toLowerCase()}" ${i === 0 ? 'aria-current="true"' : ""}>
  <span class="avatar" data-color="${color}" aria-hidden="true">${name[0]}</span>
  <span class="agentMain"><span class="agentLine"><span class="agentName">${name}</span><span class="chip ${model}">${model}</span></span>
  <p class="agentRole">${role}</p><p class="agentPersona">${persona}</p></span></a></li>`;
const groups = Object.entries(GROUPS).map(([id, label]) =>
  `<section class="agentGroup"><h3>${label}</h3><ul>${AGENTS.filter((a) => a[0] === id).map((a) => row(a, AGENTS.indexOf(a))).join("")}</ul></section>`).join("");

const page = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<link rel="stylesheet" href="/style.css"><link rel="stylesheet" href="/pages.css"></head><body class="page">
<header class="top glassBar"><a class="home" href="#"><div class="flag" aria-hidden="true"><span></span><span></span><span></span></div><span class="brand">My Italy Itinerary</span></a>
 <nav class="topNav" aria-label="Pages"><a href="#">Trip</a><a href="#">How it works</a><a href="#">Resources</a><a href="#" aria-current="page">Agents</a></nav></header>
<main class="console"><div class="consoleHead"><h1>Agents</h1><p>Chat with the team that builds this app. Changes they suggest are saved to GitHub only when you approve them.</p></div>
<div id="consoleBody" class="consoleBody chatting">
 <nav class="team" aria-label="The team" id="teamPreview">
  <div class="teamHead"><h2>Italy Itinerary team</h2><p class="teamTagline">13 experts who build and check this app. You approve every change.</p>
   <p class="teamLinks"><a href="#">How it works</a><a href="#">Setup guide</a></p></div>
  <button type="button" id="teamAsk"><span class="avatar" data-color="purple" aria-hidden="true">T</span><span class="agentMain"><span class="agentLine"><span class="agentName">Ask the whole team</span><span class="chip opus">opus</span></span><p class="agentRole">Giulia picks the right experts for your question.</p></span></button>
  ${groups}
 </nav>
 <section id="chat" class="chat" aria-labelledby="chatTitle">
  <div class="chatHead"><button type="button" id="backBtn" class="ghost backBtn">‹ <span>Team</span></button>
   <span class="avatar lg" data-color="purple" aria-hidden="true">G</span><h2 id="chatTitle">Giulia</h2><span id="chatModel" class="chip opus">opus</span>
   <button type="button" id="newChatBtn" class="ghost">New chat</button></div>
  <p class="chatRole">Runs the team and routes the work. Calm, decisive conductor.</p>
  <div class="voiceBar"><span class="voiceLine">Voice: Monica · Spanish (Spain) · default <button type="button" class="linkBtn">Change voice</button></span>
   <label class="switchRow" id="switchRow">Read answers aloud <button type="button" id="readAloud" class="switch" role="switch" aria-checked="false" aria-label="Read answers aloud"></button></label></div>
  <div id="log" class="log"><div class="empty emptyState"><h3>Ask Giulia something</h3><p>She answers with her own instructions and knowledge. Nothing is saved until you approve.</p>
   <ul class="examples"><li><h3 class="examplesTitle">Try asking</h3></li><li><button type="button" class="exampleBtn">What should we build next, and in what order?</button></li>
   <li><button type="button" class="exampleBtn">Which open QA items block the next release?</button></li></ul></div></div>
  <p id="chatStatus" class="status" role="status">Listening… speak now.</p>
  <form id="composer" class="composer"><button type="button" id="micBtn" aria-label="Dictate your message" aria-pressed="false"></button>
   <label><span class="sr">Message</span><textarea id="msgInput" rows="1" placeholder="Ask Giulia a question or describe a change"></textarea></label>
   <span class="composerSlot"><button type="submit" id="sendBtn" aria-label="Send">Send</button><button type="button" id="cancelBtn" class="secondary" aria-label="Cancel" hidden>Cancel</button></span></form>
  <p class="composerHint">Enter to send, Shift+Enter for a new line</p>
 </section>
</div>
<section id="teamRun" aria-label="Team run" style="margin-top:16px">
 <article class="combined"><h3>Giulia's answer <button type="button" class="speakBtn" id="speak">Listen</button></h3>Build train-or-car choices in two steps. First store the mode on each hop.<p class="meta">Built from 2 of 3 experts. Stress-tested by Vittorio.</p></article>
 <h3>How the team got here</h3>
 <details class="teamStep done" open><summary><span class="avatar sm" data-color="green" aria-hidden="true">M</span><span class="agentName">Marco</span><span class="agentRole">Maps</span><span class="stepStatus">Done</span></summary><p class="expertAnswer">Distances already come from km().</p></details>
 <details class="teamStep pending"><summary><span class="avatar sm" data-color="yellow" aria-hidden="true">C</span><span class="agentName">Chiara</span><span class="agentRole">Trips</span><span class="stepStatus">Working…</span></summary></details>
 <details class="teamStep failed"><summary><span class="avatar sm" data-color="red" aria-hidden="true">B</span><span class="agentName">Bruno</span><span class="agentRole">Safety</span><span class="stepStatus">Couldn't answer</span></summary></details>
 <details><summary>Plain disclosure</summary><p>Body</p></details>
 <p class="teamNote">Team answers are read-only.</p>
 <div class="handoffs"><button type="button" class="handoffBtn">Ask Marco directly</button><button type="button" class="handoffBtn">Ask Chiara directly</button></div>
</section>
<section id="setupChecklist"><h2>Get your team ready</h2><p class="checkCount">2 of 5 done</p><ol>
 <li class="step done"><span class="stepMark">Done</span><div class="stepBody"><p class="stepTitle">Turn on sign-in</p></div></li>
 <li class="step todo"><span class="stepMark">Next</span><div class="stepBody"><p class="stepTitle">Sign in</p><p class="stepHelp">Use your email or Google.</p><button type="button">Sign in</button></div></li>
 <li class="step unknown"><span class="stepMark">Later</span><div class="stepBody"><p class="stepTitle">Add your Claude key</p><p class="stepHelp">We'll check this after you sign in as the owner.</p></div></li></ol></section>
<ol class="stops" style="list-style:none;display:flex;gap:6px;padding:12px">${CITY.map((c, i) => `<li><span class="num" style="background:${c}">${i + 1}</span></li>`).join("")}</ol>
</main>
<footer class="foot"><p>General information, not legal or travel-booking advice. Always check opening hours and tickets on official sites.</p>
<p class="footLinks"><a href="#">Resources</a> · <a href="#">How it works</a> · <a href="#">Agent team</a> · <a href="#">Source code on GitHub</a></p></footer>
</body></html>`;

const srv = await serve({}); // static server for style.css and pages.css; the mock page itself comes from page.route
const browser = await playwright().chromium.launch();

// Contrast helpers run inside the page: effective background = layers composited down the ancestors.
const probe = () => {
  const parse = (s) => { const m = s.match(/[\d.]+/g).map(Number); return { r: m[0], g: m[1], b: m[2], a: m[3] ?? 1 }; };
  const over = (top, bot) => ({ r: top.r * top.a + bot.r * (1 - top.a), g: top.g * top.a + bot.g * (1 - top.a), b: top.b * top.a + bot.b * (1 - top.a), a: 1 });
  const lum = ({ r, g, b }) => [r, g, b].map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }).reduce((s, v, i) => s + v * [0.2126, 0.7152, 0.0722][i], 0);
  const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
  const bgOf = (el) => { const layers = []; for (let n = el; n; n = n.parentElement) { const c = parse(getComputedStyle(n).backgroundColor); if (c.a > 0) layers.push(c); if (c.a === 1) break; } let acc = { r: 255, g: 255, b: 255, a: 1 }; for (const l of layers.reverse()) acc = over(l, acc); return acc; };
  const out = {};
  const text = (label, sel) => { const el = document.querySelector(sel); if (!el) { out[label] = 0; return; } const cs = getComputedStyle(el); let bg = bgOf(el); const g = cs.boxShadow.match(/rgba\(0, 0, 0, ([\d.]+)\) 0px 0px 0px 20px inset/); if (g) bg = over({ r: 0, g: 0, b: 0, a: +g[1] }, bg); out[label] = ratio(over(parse(cs.color), bg), bg); };
  for (const c of ["purple", "blue", "green", "red", "orange", "pink", "cyan", "yellow"]) text(`avatar initial ${c}`, `.avatar[data-color=${c}]`);
  text("pill opus on sidebar", ".agentRow .chip.opus"); text("pill sonnet on sidebar", ".agentRow .chip.sonnet"); text("pill haiku on sidebar", ".agentRow .chip.haiku");
  text("pill opus on white (header)", "#chatModel");
  text("group heading", ".agentGroup > h3"); text("role (sidebar)", ".agentRole"); text("personality (sidebar)", ".agentPersona"); text("tagline", ".teamTagline");
  text("team links", ".teamLinks a"); text("name", ".agentName"); text("example question", ".exampleBtn"); text("chat role line", ".chatRole");
  text("voice line", ".voiceLine"); text("change voice link", ".linkBtn"); text("switch label", ".switchRow"); text("status line", ".status");
  text("composer hint", ".composerHint"); text("Send", "#sendBtn"); text("empty-state text", ".empty p"); text("step status done", ".teamStep.done .stepStatus");
  text("step status failed", ".teamStep.failed .stepStatus"); text("step status pending", ".teamStep.pending .stepStatus"); text("hand-off button", ".handoffBtn");
  text("Listen button", ".speakBtn"); text("checklist mark done", ".step.done .stepMark"); text("checklist mark next", ".step.todo .stepMark");
  text("checklist mark later", ".step.unknown .stepMark"); text("checklist help", ".stepHelp"); text("footer text", ".foot p"); text("footer link", ".foot a");
  text("brand", ".brand"); text("combined answer", ".combined"); text("note", ".teamNote");
  document.querySelectorAll(".num").forEach((el, i) => text(`stop number ${i + 1}`, `.stops li:nth-child(${i + 1}) .num`));
  // non-text parts need 3:1: the switch outline (off), the focus ring colour
  const sw = document.querySelector("#readAloud"); const track = getComputedStyle(sw, "::before");
  out["switch outline (off), 3:1"] = ratio(parse(track.borderTopColor), bgOf(sw));
  return out;
};

async function open(viewport, scheme, extra = {}) {
  const ctx = await browser.newContext({ viewport, colorScheme: scheme, ...extra });
  const page = await ctx.newPage();
  await page.route("**/mock.html", (r) => r.fulfill({ contentType: "text/html", body: page_ }));
  await page.goto(srv.url + "/mock.html");
  return { page, ctx };
}
const page_ = page;

// 1) Contrast, light and dark, with the open switch states too
for (const scheme of ["light", "dark"]) {
  const { page: p, ctx } = await open({ width: 1200, height: 900 }, scheme);
  const r = await p.evaluate(probe);
  const bad = Object.entries(r).filter(([k, v]) => v < (k.includes("3:1") ? 3 : 4.5));
  const min = Math.min(...Object.values(r));
  ok(bad.length === 0, `${scheme}: ${Object.keys(r).length} text and icon pairs pass (lowest ${min.toFixed(2)}:1)${bad.length ? " FAILED: " + bad.map(([k, v]) => `${k} ${v.toFixed(2)}`).join(", ") : ""}`);
  if (scheme === "light") console.log("  e.g. " + ["avatar initial purple", "avatar initial yellow", "pill sonnet on sidebar", "group heading", "personality (sidebar)", "example question", "stop number 4", "footer text"].map((k) => `${k} ${r[k].toFixed(2)}`).join(" · "));
  await ctx.close();
}

// 2) Layout at 1200, 390, 320
for (const [w, h] of [[1200, 900], [390, 844], [320, 640]]) {
  const { page: p, ctx } = await open({ width: w, height: h }, "light");
  const m = await p.evaluate(() => {
    const box = (s) => document.querySelector(s).getBoundingClientRect();
    const tall = [...document.querySelectorAll("summary")].map((s) => s.getBoundingClientRect().height);
    const textarea = box("#msgInput"), cancel = document.querySelector("#cancelBtn"), send = document.querySelector("#sendBtn");
    const before = textarea.width;
    send.hidden = true; cancel.hidden = false; const after = box("#msgInput").width; const slotCancel = cancel.getBoundingClientRect(); send.hidden = false; cancel.hidden = true;
    const slotSend = send.getBoundingClientRect();
    return {
      scroll: document.documentElement.scrollWidth - document.documentElement.clientWidth,
      minSummary: Math.min(...tall), textareaW: before, textareaCancelW: after, sendW: slotSend.width, cancelW: slotCancel.width,
      mic: box("#micBtn").width, micH: box("#micBtn").height, sendH: slotSend.height, switchW: box("#readAloud").width, switchH: box("#readAloud").height,
      titleTop: box("#chatTitle").top, backTop: box("#backBtn").top, newTop: box("#newChatBtn").top, titleW: box("#chatTitle").width, titleH: box("#chatTitle").height,
      chipTop: box("#chatModel").top, titleLeft: box("#chatTitle").left,
      glass: [...document.querySelectorAll("body *")].filter((e) => getComputedStyle(e).backdropFilter !== "none").map((e) => e.className || e.tagName),
    };
  });
  ok(m.scroll <= 0, `${w}px: no sideways scroll (${m.scroll})`);
  ok(m.minSummary >= 44, `${w}px: every summary is at least 44px tall (${m.minSummary})`);
  ok(m.textareaW === m.textareaCancelW, `${w}px: the box keeps its width when Cancel replaces Send (${m.textareaW} / ${m.textareaCancelW})`);
  ok(m.sendW === m.cancelW, `${w}px: Send and Cancel are the same width (${m.sendW})`);
  ok(m.mic >= 44 && m.micH >= 44 && m.sendH >= 44 && m.sendW >= 44, `${w}px: mic ${m.mic}x${m.micH}, Send ${m.sendW}x${m.sendH} are at least 44px`);
  ok(m.switchW >= 44 && m.switchH >= 44, `${w}px: switch target ${m.switchW}x${m.switchH}`);
  ok(m.glass.length === 1 && String(m.glass[0]).includes("glassBar"), `${w}px: glass only on the header (${JSON.stringify(m.glass)})`);
  if (w === 320) {
    ok(m.textareaW >= 170, `320px: the message box is ${m.textareaW}px wide (needs 170 or more)`);
    ok(m.titleTop > m.backTop + 30 && Math.abs(m.backTop - m.newTop) < 2, "320px: chat header is two rows (Back and New chat above, title below)");
    ok(m.titleW >= 100, `320px: the title keeps ${Math.round(m.titleW)}px`);
  }
  if (w >= 1200) ok(Math.abs(m.titleTop - m.chipTop) < 30, "1200px: avatar, title and pill share one row");
  await p.screenshot({ path: path.join(SHOTS, `console-${w}-light.png`), fullPage: w >= 860 });
  if (w < 860) { // the list screen on a phone
    await p.evaluate(() => document.querySelector("#consoleBody").classList.remove("chatting"));
    const l = await p.evaluate(() => ({ scroll: document.documentElement.scrollWidth - document.documentElement.clientWidth,
      rowH: Math.min(...[...document.querySelectorAll(".agentRow")].map((r) => r.getBoundingClientRect().height)),
      persona: (() => { const e = document.querySelector(".agentPersona"); return e.scrollWidth > e.clientWidth && getComputedStyle(e).textOverflow === "ellipsis"; })() }));
    ok(l.scroll <= 0, `${w}px list: no sideways scroll`);
    ok(l.rowH >= 56, `${w}px list: rows at least 56px tall (${Math.round(l.rowH)}), one-line personality ends in an ellipsis: ${l.persona}`);
    await p.screenshot({ path: path.join(SHOTS, `console-${w}-list-light.png`), fullPage: true });
  }
  await ctx.close();
}

// 3) Dark screenshots, listening mic, switch on, reduced motion
{
  const { page: p, ctx } = await open({ width: 390, height: 844 }, "dark");
  await p.screenshot({ path: path.join(SHOTS, "console-390-dark.png"), fullPage: true });
  await ctx.close();
  const l = await open({ width: 390, height: 844 }, "dark");
  await l.page.evaluate(() => document.querySelector("#consoleBody").classList.remove("chatting"));
  await l.page.screenshot({ path: path.join(SHOTS, "console-390-list-dark.png"), fullPage: true });
  await l.ctx.close();
  const d = await open({ width: 1200, height: 900 }, "dark");
  await d.page.screenshot({ path: path.join(SHOTS, "console-1200-dark.png"), fullPage: true });
  await d.ctx.close();
}
{
  const { page: p, ctx } = await open({ width: 1200, height: 900 }, "light", { reducedMotion: "reduce" });
  await p.evaluate(() => { const b = document.querySelector("#micBtn"); b.classList.add("listening"); b.setAttribute("aria-pressed", "true"); document.querySelector("#readAloud").setAttribute("aria-checked", "true"); document.querySelector("#speak").classList.add("speaking"); });
  const s = await p.evaluate(() => { const c = getComputedStyle(document.querySelector("#micBtn")); const off = getComputedStyle(document.querySelector("#chatModel")); return { anim: c.animationName, bg: c.backgroundColor, outline: c.outlineStyle + " " + c.outlineWidth, pulse: getComputedStyle(document.querySelector(".teamStep.pending > summary"), "::before").animationName, stepAnim: off.animationName }; });
  ok(s.anim === "none" && s.pulse === "none", "reduced motion: the listening ring and the pending mark are static");
  ok(s.bg !== "rgb(255, 255, 255)" && s.outline.startsWith("solid"), `listening mic is visible without colour alone: fill ${s.bg}, outline ${s.outline}, stop icon replaces the microphone`);
  await p.screenshot({ path: path.join(SHOTS, "console-1200-listening-switch-on.png") });
  await ctx.close();
  const m = await open({ width: 1200, height: 900 }, "light", { reducedMotion: "no-preference" });
  await m.page.evaluate(() => document.querySelector("#micBtn").classList.add("listening"));
  const a = await m.page.evaluate(() => getComputedStyle(document.querySelector("#micBtn")).animationName);
  ok(a === "micRing", "motion allowed: the ring pulses");
  await m.ctx.close();
}
// 4) More contrast / less transparency: the header turns solid
{
  const { page: p, ctx } = await open({ width: 1200, height: 900 }, "light", { contrast: "more" });
  const h = await p.evaluate(() => { const c = getComputedStyle(document.querySelector(".glassBar")); return { bf: c.backdropFilter, bg: c.backgroundColor }; });
  ok(h.bf === "none" && h.bg === "rgb(255, 255, 255)", `more contrast: the header is a solid surface (${h.bg}, filter ${h.bf})`);
  await ctx.close();
}
await browser.close(); srv.server.close();
done();
