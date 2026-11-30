// Agent Console (agents.html): the team list, "Get your team ready", a chat with any agent, "Ask the whole team",
// reviewing proposed changes, and reading answers aloud / dictating (window.Voice from voice.js, if present).
// The team list is public: it comes from the static /team.json, so a signed-out visit makes no /api/ call.
// Chat is for super_admin only. Hiding things here is cosmetic: every /api/ function checks the sign-in token and
// the role on every request. Security: text from agents and files is untrusted, so it goes into the page only with
// textContent (no innerHTML in this file). Chats are kept in memory only and end when the page is closed.
// Words come from i18n.js (keys starting with "console").

(() => {
  const $ = (id) => document.getElementById(id);
  const tr = (key, values) => t("console" + key, values);
  const auth = () => window.ItineraryAuth;
  const V = () => window.Voice || null;
  const lang = () => (typeof LANG === "string" && LANG === "es" ? "es" : "en");
  const loc = (v) => (typeof v === "string" ? v : v?.[lang()] || v?.en || "");
  const coarse = () => !!window.matchMedia?.("(pointer: coarse)").matches;
  const narrow = () => !!window.matchMedia?.("(max-width: 860px)").matches;
  const LEAD = "orchestrator", TESTER = "software-architect", TEAM = "team";
  const HANDOFF_MAX = 12000;

  // Builds an element. Children are nodes or strings (strings become text, never markup).
  function h(tag, props = {}, ...kids) {
    const el = document.createElement(tag);
    for (const [k, v] of Object.entries(props)) {
      if (v === undefined || v === null || v === false) continue;
      if (k === "class") el.className = v;
      else if (k === "text") el.textContent = v;
      else if (k.startsWith("on")) el.addEventListener(k.slice(2), v);
      else el.setAttribute(k, v === true ? "" : v);
    }
    for (const kid of kids.flat()) if (kid !== null && kid !== undefined && kid !== false) el.append(kid instanceof Node ? kid : String(kid));
    return el;
  }

  // ---------- State ----------
  let publicTeam = null;  // /team.json: { groups, agents } (no knowledge)
  let live = null;        // /api/agents for a super_admin: { agents (with knowledge, skills), groups, setup }
  let srv = null;         // server check: null (not asked), "checking", or { status, data }
  let current = null;
  // id -> { messages, nodes, pending, draft, note, unseen }. Each chat waits on its own reply.
  const chats = new Map();
  const freshChat = () => ({ messages: [], nodes: [], pending: null, draft: "", note: "", unseen: false });
  const chatFor = (id) => { if (!chats.has(id)) chats.set(id, freshChat()); return chats.get(id); };
  const agents = () => live?.agents || publicTeam?.agents || [];
  const groups = () => live?.groups || publicTeam?.groups || [];
  const agentById = (id) => agents().find((a) => a.id === id);
  const nameOf = (id) => agentById(id)?.name || id;
  const roleOf = (a) => loc(a?.role) || String(a?.description || "").split(". ")[0];

  // ---------- Talking to the server ----------
  async function api(path, body, signal) {
    const token = await auth()?.accessToken();
    if (!token) return { status: 401, data: { ok: false, code: "signed_out" } };
    let res, data;
    try {
      res = await fetch(path, {
        method: body ? "POST" : "GET",
        headers: { authorization: `Bearer ${token}`, ...(body ? { "content-type": "application/json" } : {}) },
        body: body ? JSON.stringify(body) : undefined,
        signal,
      });
      // A Netlify 504 page, a text/plain 500 or an empty body isn't JSON: keep the status, note the bad body.
      data = await res.json().catch(() => null);
    } catch { return { status: 0, data: { ok: false, code: signal?.aborted ? "cancelled" : "offline" } }; }
    if (!data || typeof data !== "object" || Array.isArray(data)) data = { ok: false, code: "bad_response" };
    return { status: res.status, data };
  }

  // A plain reason and next step for a failed call, even when the server sent no usable JSON.
  function reason(status, data) {
    if (data.code === "auth_unavailable") return tr("AuthUnavailable");
    if (typeof data.error === "string" && data.error) return data.error;
    if (status === 0) return tr("Offline");
    if (status === 504) return tr("TooSlow");
    if (status === 200) return tr("BadReply");
    if (status >= 500) return tr("ServerError");
    return tr("HttpError", { status });
  }

  // ---------- Get your team ready ----------
  // Steps 1-3 are checked in the browser (all public or about the signed-in person); 4-5 only through
  // GET /api/agents, which answers a super_admin alone, so nobody else learns which server keys are set.
  const STEP_GUIDE = { 1: "step-3", 3: "step-4", 4: "step-5", 5: "step-6" };
  let lastDone = 0, authTimedOut = false;

  function steps() {
    const a = auth();
    const missing = srv?.status === 200 ? srv.data.setup?.missing || [] : null;
    const serverDown = srv && srv !== "checking" && srv.status !== 200 && srv.status !== 403 && srv.status !== 401;
    const s1 = a?.configured && !a.failed ? "done" : a?.failed || (authTimedOut && !a?.ready) ? "failed" : "todo";
    const s2 = s1 !== "done" ? "later" : !a.ready ? "checking" : a.user && srv?.status !== 401 ? "done" : "todo";
    const s3 = s2 !== "done" ? "later" : a.role !== "super_admin" || srv?.status === 403 ? "todo"
      : srv === "checking" ? "checking" : srv?.status === 200 ? "done" : serverDown && ["auth_unavailable", "offline"].includes(srv.data.code) ? "failed" : srv ? "done" : "checking";
    const ok3 = s3 === "done";
    const s4 = !ok3 ? "unknown" : srv === "checking" ? "checking" : missing ? (missing.includes("ANTHROPIC_API_KEY") ? "todo" : "done") : "todo";
    const s5 = !ok3 ? "unknown" : srv === "checking" ? "checking" : missing ? (missing.some((m) => /^GITHUB_/.test(m)) ? "todo" : "done") : "todo";
    return [s1, s2, s3, s4, s5];
  }
  const isReady = () => srv?.status === 200 && !(srv.data.setup?.missing || []).length;

  function stepButton(n, state) {
    if (state === "failed") return h("button", { type: "button", onclick: recheck }, tr("CheckAgain"));
    if (n === 2) return h("button", { type: "button", id: "gateSignIn", onclick: () => auth()?.openSignIn() }, tr("Step2Title"));
    const how = h("a", { class: "btnLink", href: "guide/#" + STEP_GUIDE[n] }, tr("ShowHow"));
    return n >= 4 ? [how, " ", h("button", { type: "button", class: "secondary", onclick: recheck }, tr("CheckAgain"))] : how;
  }

  function renderChecklist() {
    const st = steps(), done = st.filter((x) => x === "done").length;
    const next = st.findIndex((x) => x === "todo" || x === "failed");
    const a = auth();
    $("setupSteps").replaceChildren(...st.map((state, i) => {
      const n = i + 1, isNext = i === next;
      const cls = state === "done" ? "done" : isNext ? "todo" : "unknown";
      const mark = state === "done" ? tr("StepDone") : state === "checking" ? tr("StepChecking") : isNext ? tr("StepNext") : tr("StepLater");
      let help = tr(`Step${n}Help`);
      if (state === "failed") help = n === 3 && srv?.data?.code === "auth_unavailable" ? tr("AuthUnavailable") : tr("StepFailed");
      else if (n === 3 && isNext && a?.user) help = tr("Step3Email", { email: a.user.email || "" });
      else if (n >= 4 && state === "unknown") help = tr("StepCantCheck");
      else if (n === 4 && isNext && srv && srv !== "checking" && srv.status !== 200) help = srv.status === 404 ? tr("NoFunctions") : reason(srv.status, srv.data);
      return h("li", { class: `step ${cls}`, "data-step": n },
        h("span", { class: "stepMark" }, mark),
        h("div", { class: "stepBody" },
          h("p", { class: "stepTitle" }, tr(`Step${n}Title`)),
          h("p", { class: "stepHelp" }, help),
          n >= 4 && isNext && state !== "failed" ? h("p", { class: "stepHelp" }, tr("RedeployNote")) : null,
          isNext ? stepButton(n, state) : null));
    }));
    $("setupCount").textContent = tr("ReadyCount", { done, total: 5 });
    $("setupCompactCount").textContent = tr("ReadyCount", { done, total: 5 });
    const ready = isReady();
    $("setupChecklist").hidden = ready;
    $("setupCompact").hidden = ready;
    if (done > lastDone && lastDone > 0) say(tr("StepChanged", { n: done, next: next >= 0 ? tr(`Step${next + 1}Title`) : "" }));
    lastDone = done;
    syncLock();
  }

  function recheck() {
    authTimedOut = false;
    if (auth()?.user && auth().role === "super_admin") checkServer(); else renderChecklist();
  }

  // Asks /api/agents (super_admin only). Gives up after 15 s, so "Checking…" never spins forever.
  let checkId = 0;
  async function checkServer() {
    const me = ++checkId;
    srv = "checking"; renderChecklist();
    const ctl = new AbortController(), timer = setTimeout(() => ctl.abort(), 15000);
    const { status, data } = await api("/api/agents", null, ctl.signal);
    clearTimeout(timer);
    if (me !== checkId) return;
    srv = { status, data: status === 0 && ctl.signal.aborted ? { ok: false, code: "offline" } : data };
    if (status === 200 && Array.isArray(data.agents)) {
      live = { agents: data.agents, groups: data.groups?.length ? data.groups : groups(), setup: data.setup };
      const missing = data.setup?.missing || [];
      $("setupBanner").hidden = !missing.length;
      $("setupBanner").textContent = missing.length ? tr("ServerSetup", { names: missing.join(", ") }) : "";
    } else { live = null; $("setupBanner").hidden = true; }
    renderTeam();
    renderChecklist();
    if (current) openChat(current, { push: false, focus: false, show: $("consoleBody").classList.contains("chatting") });
  }

  // ---------- The team list ----------
  async function loadTeam() {
    try {
      const r = await fetch("team.json", { cache: "no-cache" });
      const j = await r.json();
      if (!Array.isArray(j.agents)) throw new Error("bad team.json");
      publicTeam = j;
    } catch { publicTeam = null; }
  }

  function avatar(a, cls = "") {
    return h("span", { class: ("avatar " + cls).trim(), "data-color": a?.color || "", "aria-hidden": "true" }, (a?.name || "?").slice(0, 1));
  }

  function renderTeam() {
    const list = agents();
    $("teamTagline").textContent = list.length ? tr("Tagline", { n: list.length }) : "";
    $("teamAskRole").textContent = tr("TeamRow", { lead: nameOf(LEAD) });
    if (!list.length) { $("agentList").replaceChildren(h("p", { class: "agentRole" }, tr("TeamListFailed"))); return; }
    const grp = groups().map((g) => ({ id: g.id, label: t(g.label) === g.label ? g.id : t(g.label) }));
    if (list.some((a) => !grp.some((g) => g.id === a.group))) grp.push({ id: "other", label: tr("GroupOther") });
    $("agentList").replaceChildren(...grp.map((g) => {
      const rows = list.filter((a) => (grp.some((k) => k.id === a.group) ? a.group : "other") === g.id);
      if (!rows.length) return null;
      return h("section", { class: "agentGroup" }, h("h3", {}, g.label), h("ul", {}, rows.map((a) => h("li", {},
        h("a", { class: "agentRow", href: "#" + encodeURIComponent(a.id), "data-agent": a.id, "aria-current": a.id === current ? "true" : null },
          avatar(a),
          h("span", { class: "agentMain" },
            h("span", { class: "agentLine" }, h("span", { class: "agentName" }, a.name), h("span", { class: "chip " + a.model }, a.model),
              h("span", { class: "rowStatus", hidden: true })),
            h("p", { class: "agentRole" }, roleOf(a)),
            h("p", { class: "agentPersona" }, a.personality || "")))))));
    }).filter(Boolean));
    syncRows();
  }

  // The "Working" / "New answer" marks and the selected row, updated in place (keeps focus where it is).
  function syncRows() {
    document.querySelectorAll("#teamPreview [data-agent]").forEach((row) => {
      const id = row.dataset.agent, c = chats.get(id);
      if (id === current) row.setAttribute("aria-current", "true"); else row.removeAttribute("aria-current");
      const st = row.querySelector(".rowStatus");
      if (!st) return;
      const text = c?.pending ? tr("RowWorking") : c?.unseen ? tr("RowNew") : "";
      st.textContent = text; st.hidden = !text;
    });
  }

  // ---------- Opening a chat ----------
  function hashAgent() {
    try { return decodeURIComponent(location.hash.slice(1)); } catch { return ""; }
  }
  const known = (id) => id === TEAM || !!agentById(id);

  function openChat(id, { push = true, focus = true, show = true } = {}) {
    if (!known(id)) return;
    if (current !== id) {
      V()?.stop();
      if (current) chatFor(current).draft = $("msgInput").value;
      $("msgInput").value = chatFor(id).draft; chatFor(id).draft = "";
      grow();
    }
    current = id;
    chatFor(id).unseen = false;
    const a = id === TEAM ? null : agentById(id);
    const title = a ? a.name : tr("TeamTitle");
    $("chatTitle").textContent = title;
    $("chatAvatar").textContent = (a ? a.name : nameOf(LEAD)).slice(0, 1);
    $("chatAvatar").dataset.color = a ? a.color || "" : agentById(LEAD)?.color || "purple";
    const model = a ? a.model : agentById(LEAD)?.model || "opus";
    $("chatModel").textContent = model;
    $("chatModel").className = "chip " + model;
    $("chatRole").textContent = a ? [roleOf(a), a.personality].filter(Boolean).join(". ") : tr("TeamIntro", { lead: nameOf(LEAD), tester: nameOf(TESTER) });
    const label = a ? tr("MessageLabel", { name: a.name }) : tr("MessageLabelTeam");
    $("msgLabel").textContent = label;
    $("msgInput").setAttribute("aria-label", label);
    renderAbout(a);
    renderLog();
    syncRows();
    syncComposer();
    if (show) $("consoleBody").classList.add("chatting");
    if (push && location.hash.slice(1) !== encodeURIComponent(id)) history.pushState({ agent: id }, "", "#" + encodeURIComponent(id));
    // On a phone, focus the title: focusing the box would raise the keyboard and hide the examples.
    if (focus) (narrow() || !isReady() ? $("chatTitle") : $("msgInput")).focus();
  }

  function renderAbout(a) {
    $("about").hidden = !a;
    if (!a) return;
    $("aboutTitle").textContent = tr("About", { name: a.name });
    const docs = (a.knowledge || []).filter((k) => k.kind === "doc"), examples = (a.knowledge || []).filter((k) => k.kind === "example");
    $("aboutBody").replaceChildren(
      a.personality ? h("p", { class: "personality" }, a.personality) : null,
      a.description ? h("p", { class: "job" }, a.description) : null,
      a.knowledge ? h("p", { class: "meta" }, tr("Knowledge", { docs: docs.length, examples: examples.length }), " · ", tr("Skills", { n: (a.skills || []).length })) : null,
      a.knowledge?.length ? h("ul", {}, a.knowledge.map((k) => h("li", {},
        h("span", { class: "mono" }, k.path.split("/").pop()), " — ", k.title,
        k.source && /^https:\/\//.test(k.source) ? [" (", h("a", { href: k.source, target: "_blank", rel: "noopener noreferrer" }, tr("Source")), ")"] : null))) : null,
      a.skills?.length ? h("p", { class: "meta" }, a.skills.join(", ")) : null);
  }

  function showTeam() {
    $("consoleBody").classList.remove("chatting");
    document.querySelector(`#teamPreview [data-agent="${CSS.escape(current || "")}"]`)?.focus();
  }

  // ---------- The log ----------
  function examplesFor(id) {
    if (id === TEAM) return [tr("ExTeam1"), tr("ExTeam2")];
    return (agentById(id)?.examples || []).map(loc).filter(Boolean);
  }

  function emptyState() {
    const id = current, ready = isReady();
    const intro = id === TEAM
      ? [h("p", {}, tr("TeamEmpty", { lead: nameOf(LEAD) })), h("p", { class: "emptyTime" }, tr("TeamCost"))]
      : [h("p", {}, tr("EmptyChat", { name: nameOf(id) }))];
    const ex = examplesFor(id);
    return h("div", { class: "empty emptyState" }, intro,
      ex.length ? [h("h3", { class: "examplesTitle" }, tr("TryAsking")),
        h("ul", { class: "examples" }, ex.map((q) => h("li", {}, ready
          ? h("button", { type: "button", class: "exampleBtn", onclick: () => fillBox(q) }, q)
          : h("span", { class: "exampleBtn", "aria-disabled": "true" }, q)))),
        ready ? null : h("p", { class: "meta" }, tr("LockedExamples"))] : null);
  }

  function fillBox(text) {
    const input = $("msgInput");
    input.value = text; grow(); input.focus();
  }

  function renderLog() {
    if (!current) return;
    const c = chatFor(current);
    $("log").replaceChildren(...(c.nodes.length ? c.nodes : [emptyState()]));
    $("log").scrollTop = $("log").scrollHeight;
  }

  const isShown = (c) => !!current && chats.get(current) === c;
  function add(c, node) {
    c.nodes.push(node);
    if (isShown(c)) renderLog();
  }
  function say(text) { if (current) { chatFor(current).note = text; syncComposer(); } }

  // ---------- The composer ----------
  // Locked until the team is ready: readonly (not disabled) so keyboard and screen-reader users hear why.
  function syncLock() {
    const locked = !isReady(), input = $("msgInput"), send = $("sendBtn");
    input.readOnly = locked;
    if (locked) input.setAttribute("aria-disabled", "true"); else input.removeAttribute("aria-disabled");
    if (locked) send.setAttribute("aria-disabled", "true"); else send.removeAttribute("aria-disabled");
    $("lockedNote").hidden = !locked;
    $("keyHint").hidden = locked || coarse();
    $("voiceBar").hidden = locked || !V()?.canSpeak();
    $("micBtn").hidden = locked || !V()?.canDictate();
    syncVoice();
    syncComposer();
    if (current && !chatFor(current).nodes.length) renderLog();
  }

  // Send and Cancel share one slot and follow the chat on screen, not whichever agent was asked last.
  function syncComposer() {
    const c = current ? chatFor(current) : null, a = agentById(current);
    const name = current === TEAM ? "" : a?.name || "";
    $("msgInput").placeholder = !isReady() ? tr("LockedPlaceholder") : current === TEAM ? tr("PlaceholderTeam") : tr("Placeholder", { name });
    $("sendBtn").disabled = !!c?.pending;
    $("sendBtn").hidden = !!c?.pending;
    $("sendBtn").setAttribute("aria-label", tr("Send"));
    $("cancelBtn").hidden = !c?.pending;
    $("cancelBtn").setAttribute("aria-label", current === TEAM ? tr("CancelLabelTeam") : tr("CancelLabel", { name }));
    $("chatStatus").textContent = c?.pending ? (c.pending.status || tr("Thinking", { name })) : c?.note || "";
  }

  function grow() { const el = $("msgInput"); el.style.height = "auto"; el.style.height = Math.min(el.scrollHeight, window.innerHeight * 0.4) + "px"; }

  // Puts an unsent message back: in the box if that chat is on screen, otherwise as that chat's draft.
  function giveBack(c, text) {
    const input = $("msgInput");
    if (isShown(c)) { if (!input.value) { input.value = text; grow(); } }
    else if (!c.draft) c.draft = text;
  }

  // Locked: Send (or a tap on the box) jumps to the next step instead.
  function toNextStep() {
    const next = document.querySelector("#setupSteps .step.todo");
    $("setupChecklist").scrollIntoView({ block: "start", behavior: "smooth" });
    const btn = next?.querySelector("button, a");
    (btn || $("setupTitle")).focus?.({ preventScroll: true });
    if (next) say(tr("LockedNextStep", { step: next.querySelector(".stepTitle").textContent }));
  }

  function submit(e) {
    e.preventDefault();
    if (!isReady()) return toNextStep();
    if (current === TEAM) return askTeam();
    return send();
  }

  // ---------- Chat with one agent ----------
  async function send() {
    const input = $("msgInput"), text = input.value.trim();
    if (!text || !current || current === TEAM) return;
    const id = current, a = agentById(id), c = chatFor(id);
    if (c.pending) return;
    V()?.stop();
    const ctl = new AbortController();
    c.pending = ctl; c.note = "";
    c.messages.push({ role: "user", content: text });
    const mine = h("div", { class: "bubble user" }, text);
    add(c, mine);
    input.value = ""; grow();
    syncComposer(); syncRows();
    const { status, data } = await api("/api/agent-chat", { agent: id, messages: c.messages, lang: lang() }, ctl.signal);
    c.pending = null;
    syncRows();
    if (ctl.signal.aborted) {
      if (ctl.signal.reason === "new") return; // New chat cleared this conversation; nothing to show
      // Cancelled: the question and any late answer stay out of the history; the text goes back in the box.
      c.messages.pop();
      c.nodes = c.nodes.filter((n) => n !== mine);
      c.note = tr("Cancelled");
      giveBack(c, text);
      if (isShown(c)) renderLog();
      return syncComposer();
    }
    syncComposer();
    if (status !== 200 || !data.ok) {
      c.messages.pop();
      giveBack(c, text);
      add(c, h("div", { class: "bubble err", role: "alert" }, tr("SendFailed") + " " + reason(status, data)));
      if (status === 401 || status === 403) lostAccess();
      return;
    }
    const notes = { time: tr("NoteTime"), max_tokens: tr("NoteLength"), refusal: tr("NoteRefusal") };
    const reply = typeof data.reply === "string" ? data.reply : "";
    const meta = [data.filesRead?.length ? tr("ReadFiles", { files: data.filesRead.join(", ") }) : "", ...(data.notes || []).map((n) => notes[n] || "")].filter(Boolean);
    const proposal = data.proposal ? decodeProposal(data.proposal) : null;
    c.messages.push({ role: "assistant", content: reply || (proposal ? `I proposed changes: ${proposal.summary || proposal.message}` : "…") });
    add(c, h("div", { class: "bubble agent" }, reply || "…", meta.length ? h("div", { class: "meta" }, meta.join(" · ")) : null,
      reply ? speakButton(reply, a?.name || "") : null));
    if (proposal) add(c, proposalCard(proposal, data.proposal));
    answered(c, reply);
  }

  // An answer arrived: read it aloud if it is for the chat on screen (and the switch is on), else mark the row.
  function answered(c, text) {
    if (isShown(c)) { if (text) V()?.speak(text, lang()); }
    else { c.unseen = true; syncRows(); }
  }

  // Stops waiting for this chat's answer. The function may still finish on Netlify; its answer is ignored.
  function cancel() {
    if (!current) return;
    V()?.stop();
    chatFor(current).pending?.abort("cancel");
    $("msgInput").focus();
  }

  function newChat() {
    if (!current) return;
    V()?.stop();
    chatFor(current).pending?.abort("new");
    chats.set(current, freshChat());
    renderLog();
    syncComposer(); syncRows();
    $("msgInput").focus();
  }

  // Signed out or no longer an admin in the middle of a chat: re-check and show the checklist.
  function lostAccess() { srv = null; recheck(); }

  // ---------- Ask the whole team ----------
  // The browser runs the steps (docs/decisions.md, 2026-11-30): route -> experts in parallel -> stress test -> combine.
  // Each step is its own function run with its own token and role check; the plan and answers come back sealed and
  // are passed on unchanged. One AbortController per request, so Cancel stops all of them at once.
  function teamStep(label, a, cls = "teamStep pending") {
    const status = h("span", { class: "stepStatus" }, tr("PartWaiting"));
    const body = h("div", { class: "stepBody" });
    const node = h("details", { class: cls }, h("summary", {}, a ? avatar(a, "sm") : null, h("span", { class: "agentName" }, label),
      a ? h("span", { class: "agentRole" }, roleOf(a)) : null, status), body);
    return { node, status, body, set(state, text) { node.className = "teamStep " + state; status.textContent = text; } };
  }

  function partReason(status, data) {
    if (status === 0) return tr("PartOffline");
    if (status === 504 || data.code === "timeout" || data.code === "no_answer") return tr("PartTooSlow");
    if (data.code === "expired") return tr("TeamExpired");
    return tr("PartServer");
  }

  async function askTeam(pick) {
    const input = $("msgInput"), question = (pick?.question ?? input.value).trim();
    const c = chatFor(TEAM);
    if (!question || c.pending) return;
    V()?.stop();
    const run = { ctls: new Set(), status: "", abort(why) { run.cancelled = why || "cancel"; run.ctls.forEach((x) => x.abort(why)); } };
    c.pending = run; c.note = "";
    const call = async (path, body) => {
      const ctl = new AbortController(); run.ctls.add(ctl);
      const r = await api(path, body, ctl.signal);
      run.ctls.delete(ctl);
      return r;
    };
    const status = (text) => { run.status = text; if (isShown(c)) syncComposer(); };
    document.querySelectorAll("#teamRun").forEach((n) => n.removeAttribute("id"));
    const top = h("div", { class: "teamTop" });
    const parts = h("div", { class: "teamParts" });
    const foot = h("div", { class: "teamFoot" });
    const block = h("section", { id: "teamRun", class: "teamRun", "aria-label": tr("TeamTitle") }, top, h("h3", { class: "teamParts" }, tr("TeamParts")), parts, foot);
    const mine = h("div", { class: "bubble user" }, question);
    add(c, mine); add(c, block);
    if (!pick) { input.value = ""; grow(); }
    syncComposer(); syncRows();
    const finish = () => { c.pending = null; if (isShown(c)) syncComposer(); syncRows(); };
    const cancelled = (steps) => {
      steps.forEach((s) => { if (/pending/.test(s.node.className)) s.set("failed", tr("PartStopped")); });
      foot.replaceChildren(h("p", { class: "teamNote", role: "status" }, tr("TeamCancelled")));
      giveBack(c, question); finish();
    };
    const fail = (text, extra) => { top.replaceChildren(h("p", { class: "bubble err", role: "alert" }, text), extra || ""); giveBack(c, question); finish(); };

    // 1. Giulia picks (or the owner did).
    const lead = agentById(LEAD), tester = agentById(TESTER);
    const planStep = teamStep(tr("TeamPlan", { lead: nameOf(LEAD) }), lead);
    planStep.set("pending", tr("PartWorking"));
    parts.append(planStep.node);
    status(tr("TeamRouting", { lead: nameOf(LEAD) }));
    const route = await call("/api/team-route", { question, lang: lang(), ...(pick ? { pick: { experts: pick.experts, stressTest: pick.stressTest } } : {}) });
    if (run.cancelled) return run.cancelled === "new" ? undefined : cancelled([planStep]);
    if (route.status === 401 || route.status === 403) { fail(tr("SendFailed") + " " + reason(route.status, route.data)); return lostAccess(); }
    if (route.status !== 200 || !route.data.ok) {
      planStep.set("failed", tr("PartFailed"));
      // Giulia couldn't pick (no pick, a refusal, a Claude problem): the owner can pick by hand. Anything else
      // (sign-in unreachable, offline, not set up) gets its plain reason; picking by hand wouldn't help.
      if (route.status === 502 || route.status === 429 || route.status === 504 || ["no_pick", "refusal"].includes(route.data.code))
        return fail(tr("TeamRouteFailed", { lead: nameOf(LEAD) }), ownerPick(question, [mine, block]));
      return fail(tr("SendFailed") + " " + reason(route.status, route.data));
    }
    const plan = route.data.plan, experts = route.data.experts || [], stress = !!route.data.stressTest;
    planStep.set("done", tr("PartDone"));
    planStep.body.append(h("p", { class: "expertAnswer" }, [
      tr("TeamPicked", { names: experts.map((e) => e.name).join(", ") }),
      route.data.reason || "",
      ...experts.filter((e) => e.focus).map((e) => `- ${e.name}: ${e.focus}`),
      stress ? tr("TeamStressYes", { tester: nameOf(TESTER) }) : tr("TeamStressNo"),
      route.data.stressReason || "",
    ].filter(Boolean).join("\n")));

    // 2. The experts, in parallel.
    const steps = experts.map((e) => ({ e, step: teamStep(e.name, agentById(e.agent)) }));
    steps.forEach(({ step }) => { step.set("pending", tr("PartWorking")); parts.append(step.node); });
    let finished = 0;
    const names = experts.map((e) => e.name).join(", ");
    status(tr("TeamWorking", { names, n: experts.length, done: 0 }));
    const results = await Promise.all(steps.map(async ({ e, step }) => {
      const r = await call("/api/team-answer", { plan, agent: e.agent });
      if (run.cancelled) return null;
      finished++;
      status(tr("TeamWorking", { names, n: experts.length, done: finished }));
      if (r.status === 200 && r.data.ok && r.data.answer) {
        const partial = (r.data.notes || []).some((n) => n === "time" || n === "max_tokens");
        step.set(partial ? "done partial" : "done", partial ? tr("PartPartial") : tr("PartDone"));
        step.body.append(h("p", { class: "expertAnswer" }, r.data.reply));
        if (r.data.filesRead?.length) step.body.append(h("p", { class: "meta" }, tr("ReadFiles", { files: r.data.filesRead.join(", ") })));
        step.body.append(handoffButton(e.agent, question, () => run.combined, r.data.reply));
        return { agent: e.agent, answer: r.data.answer, reply: r.data.reply };
      }
      step.set("failed", `${tr("PartFailed")}: ${partReason(r.status, r.data)}`);
      step.body.append(handoffButton(e.agent, question, () => run.combined, ""));
      return null;
    }));
    if (run.cancelled) return run.cancelled === "new" ? undefined : cancelled([planStep, ...steps.map((s) => s.step)]);
    const got = results.filter(Boolean);
    if (!got.length) return fail(tr("TeamAllFailed"));

    // 3. The stress test (only when the plan asks for it).
    let review = null, reviewStep = null;
    if (stress) {
      reviewStep = teamStep(tr("TeamStressTitle", { tester: nameOf(TESTER) }), tester);
      reviewStep.set("pending", tr("PartWorking"));
      parts.append(reviewStep.node);
      status(tr("TeamStressing", { tester: nameOf(TESTER) }));
      const r = await call("/api/team-answer", { plan, agent: TESTER, answers: got.map((g) => g.answer) });
      if (run.cancelled) return run.cancelled === "new" ? undefined : cancelled([reviewStep]);
      if (r.status === 200 && r.data.ok && r.data.answer) {
        review = r.data.answer;
        reviewStep.set("done", tr("PartDone"));
        reviewStep.body.append(h("p", { class: "reviewAnswer" }, r.data.reply));
      } else reviewStep.set("failed", `${tr("PartFailed")}: ${partReason(r.status, r.data)}`);
    }

    // 4. Giulia combines. If that fails, the experts' notes stay and only this step can be retried.
    const combine = async () => {
      status(tr("TeamCombining", { lead: nameOf(LEAD) }));
      const r = await call("/api/team-combine", { plan, answers: got.map((g) => g.answer), ...(review ? { review } : {}) });
      if (run.cancelled) return run.cancelled === "new" ? undefined : cancelled([]);
      if (r.status !== 200 || !r.data.ok || !r.data.reply) {
        steps.forEach(({ step }) => { step.node.open = true; });
        top.replaceChildren(h("p", { class: "bubble err", role: "alert" }, tr("TeamCombineFailed", { lead: nameOf(LEAD) })),
          h("button", { type: "button", class: "secondary retryCombine", onclick: () => {
            if (chatFor(TEAM).pending) return;
            c.pending = run; run.cancelled = null; syncComposer(); syncRows(); combine();
          } }, tr("TeamRetryCombine")));
        return finish();
      }
      const missing = experts.filter((e) => !got.some((g) => g.agent === e.agent)).map((e) => e.name);
      const meta = [tr("TeamBuiltFrom", { done: got.length, total: experts.length }),
        missing.length ? tr("TeamNoAnswerFrom", { names: missing.join(", ") }) : "",
        stress ? (review ? tr("TeamStressed", { tester: nameOf(TESTER) }) : tr("TeamNoStress", { tester: nameOf(TESTER) })) : ""].filter(Boolean).join(" ");
      run.combined = r.data.reply;
      top.replaceChildren(h("article", { class: "combined" },
        h("h3", {}, h("span", {}, tr("TeamFinalTitle", { lead: nameOf(LEAD) })), speakButton(r.data.reply, nameOf(LEAD))),
        r.data.reply, h("p", { class: "meta" }, meta)));
      foot.replaceChildren(h("p", { class: "teamNote" }, tr("TeamReadOnly")),
        h("div", { class: "handoffs" }, got.slice(0, 3).map((g) => handoffButton(g.agent, question, () => run.combined, g.reply))));
      finish();
      status("");
      c.note = tr("TeamReady", { lead: nameOf(LEAD) }); if (isShown(c)) syncComposer();
      if (isShown(c)) block.scrollIntoView?.({ block: "start" });
      answered(c, r.data.reply);
    };
    await combine();
  }

  // When Giulia can't pick: the owner picks 1-4 experts (and the stress test) by hand. No Claude call for the pick.
  function ownerPick(question, drop) {
    const boxes = agents().filter((a) => a.id !== LEAD).map((a) => h("label", { class: "pickRow" },
      h("input", { type: "checkbox", value: a.id }), " ", a.name, " · ", roleOf(a)));
    const stress = h("input", { type: "checkbox", class: "pickStress" });
    const note = h("p", { class: "meta", role: "status" });
    return h("fieldset", { class: "ownerPick" }, h("legend", {}, tr("TeamPickTitle")), boxes,
      h("label", { class: "pickRow" }, stress, " ", tr("TeamPickStress", { tester: nameOf(TESTER) })), note,
      h("button", { type: "button", onclick: () => {
        const picked = boxes.map((b) => b.querySelector("input")).filter((i) => i.checked).map((i) => i.value);
        if (!picked.length || picked.length > 4) { note.textContent = tr("TeamPickNone"); return; }
        if (chatFor(TEAM).pending) return;
        const c = chatFor(TEAM);
        c.nodes = c.nodes.filter((n) => !drop.includes(n));
        if ($("msgInput").value.trim() === question) { $("msgInput").value = ""; grow(); }
        askTeam({ question, experts: picked, stressTest: stress.checked });
      } }, tr("TeamPickRun")));
  }

  // "Ask {name} directly": that agent's own chat, with the context filled in but not sent.
  function handoffButton(agentId, question, combined, own) {
    const name = nameOf(agentId);
    return h("button", { type: "button", class: "handoffBtn", onclick: () => {
      openChat(agentId);
      const text = tr("Handoff", { question, lead: nameOf(LEAD), combined: combined() || "", name, own }).slice(0, HANDOFF_MAX);
      fillBox(text);
    } }, tr("TeamAskDirect", { name }));
  }

  // ---------- Read aloud and dictation (window.Voice; all optional) ----------
  let speaking = null; // the Listen button that is playing
  function resetSpeak() {
    if (!speaking) return;
    speaking.classList.remove("speaking"); speaking.setAttribute("aria-pressed", "false"); speaking.textContent = tr("Listen");
    speaking = null;
  }
  function speakButton(text, name) {
    if (!V()?.canSpeak()) return null;
    const b = h("button", { type: "button", class: "speakBtn", "aria-pressed": "false", "aria-label": tr("ListenLabel", { name }) }, tr("Listen"));
    b.addEventListener("click", () => {
      if (speaking === b) { V().stopSpeaking(); resetSpeak(); return; }
      V().stop(); resetSpeak();
      const started = V().speak(text, lang(), { force: true, onEnd: resetSpeak, onError: () => { resetSpeak(); say(tr("SpeakFailed")); } });
      if (!started) return;
      speaking = b; b.classList.add("speaking"); b.setAttribute("aria-pressed", "true"); b.textContent = tr("ListenStop");
    });
    return b;
  }

  const langName = (l) => { try { return new Intl.DisplayNames([lang()], { type: "language" }).of(l); } catch { return l; } };
  function syncVoice() {
    const v = V(); if (!v?.canSpeak()) return;
    const on = v.isOn();
    $("readAloud").setAttribute("aria-checked", String(on));
    $("voiceLine").hidden = !on;
    if (!on) return;
    const list = v.listVoices(lang()), chosen = list.find((x) => x.selected) || list.find((x) => x.isDefault) || list[0];
    const isDefault = !v.getVoice() || !list.some((x) => x.selected);
    $("voiceName").textContent = chosen ? tr("VoiceLine", { voice: chosen.name + (isDefault ? " · " + tr("VoiceDefault") : ""), lang: chosen.label })
      : tr("VoiceLine", { voice: tr("VoiceDefault"), lang: "" });
  }

  function voiceRows(list) {
    return list.map((x) => h("div", { class: "voiceRow" },
      h("label", {}, h("input", { type: "radio", name: "voice", value: x.name, checked: x.selected || null, onchange: () => { V().setVoice(x.name); syncVoice(); } }),
        " ", x.name, " · ", x.label, x.isDefault ? " · " + tr("VoiceDefault") : "", " · ", x.isLocal ? tr("VoiceDevice") : tr("VoiceOnline")),
      h("button", { type: "button", class: "linkBtn", onclick: () => V().speak(tr("VoiceSample"), x.lang, { force: true, voice: x.name }) }, tr("VoiceHear", { voice: x.name }))));
  }
  let unsubVoices = null;
  function openVoices() {
    const v = V(); if (!v) return;
    const fill = () => {
      const mine = v.listVoices(lang()), all = v.listVoices("*"), other = all.filter((x) => !mine.some((m) => m.name === x.name));
      if (!all.length) { $("voiceList").replaceChildren(h("p", { class: "muted" }, tr("VoiceLoading"))); return false; }
      $("voiceList").replaceChildren(
        h("fieldset", {}, h("legend", {}, tr("VoiceGroup", { language: langName(lang()) })), voiceRows(mine)),
        other.length ? h("details", {}, h("summary", {}, tr("VoiceOther")), voiceRows(other)) : null);
      return true;
    };
    if (!fill()) setTimeout(() => {
      if (!fill()) { $("voiceList").replaceChildren(h("p", { class: "muted" }, tr("VoiceNone"))); v.setOn(false); syncVoice(); }
    }, 2000);
    unsubVoices?.(); unsubVoices = v.onVoicesChanged(fill);
    $("voiceDialog").showModal();
  }

  const MIC = { denied: "MicBlocked", "no-speech": "MicNoSpeech", network: "MicNetwork", "no-mic": "MicNone", unsupported: "MicUnsupported", error: "MicGeneric" };
  function micState(listening) {
    $("micBtn").classList.toggle("listening", listening);
    $("micBtn").setAttribute("aria-pressed", String(listening));
    $("micBtn").setAttribute("aria-label", listening ? tr("MicStop") : tr("Mic"));
  }
  function dictate() {
    const v = V(), input = $("msgInput"), base = input.value;
    resetSpeak();
    const sep = base && !/\s$/.test(base) ? " " : "";
    v.dictate((text) => { input.value = base + sep + text; grow(); }, (state) => {
      if (state === "listening") { micState(true); say(tr("Listening")); return; }
      if (state === "idle") { micState(false); if (current && chatFor(current).note === tr("Listening")) say(""); input.focus(); return; }
      say(state === "language" ? tr("MicLang", { language: langName(lang()) }) : tr(MIC[state] || "MicGeneric"));
    }, lang());
  }
  function micClick() {
    const v = V(); if (!v?.canDictate() || !isReady()) return;
    if (v.isListening()) { v.stopListening(); return; }
    if (!v.micAccepted()) { $("micDialog").showModal(); return; }
    dictate();
  }

  // ---------- Proposals and diffs ----------
  function decodeProposal(sealed) {
    try {
      const b64 = sealed.payload.replace(/-/g, "+").replace(/_/g, "/");
      const bytes = Uint8Array.from(atob(b64), (ch) => ch.charCodeAt(0));
      return JSON.parse(new TextDecoder().decode(bytes));
    } catch { return null; }
  }

  // Line diff (longest common subsequence). Returns [{ type: "same"|"add"|"del", text }].
  function diffLines(a, b) {
    const A = a === null ? [] : a.split("\n"), B = b === null ? [] : b.split("\n");
    let s = 0;
    while (s < A.length && s < B.length && A[s] === B[s]) s++;
    let ea = A.length, eb = B.length;
    while (ea > s && eb > s && A[ea - 1] === B[eb - 1]) { ea--; eb--; }
    const mid = [], n = ea - s, m = eb - s;
    if (n * m > 4_000_000) return null; // too big to compare here
    const L = Array.from({ length: n + 1 }, () => new Uint32Array(m + 1));
    for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--)
      L[i][j] = A[s + i] === B[s + j] ? L[i + 1][j + 1] + 1 : Math.max(L[i + 1][j], L[i][j + 1]);
    let i = 0, j = 0;
    while (i < n || j < m) {
      if (i < n && j < m && A[s + i] === B[s + j]) { mid.push({ type: "same", text: A[s + i] }); i++; j++; }
      else if (j < m && (i === n || L[i][j + 1] >= L[i + 1][j])) { mid.push({ type: "add", text: B[s + j] }); j++; }
      else { mid.push({ type: "del", text: A[s + i] }); i++; }
    }
    return [...A.slice(0, s).map((x) => ({ type: "same", text: x })), ...mid, ...A.slice(ea).map((x) => ({ type: "same", text: x }))];
  }

  function diffView(f) {
    const lines = diffLines(f.before, f.after);
    const pre = h("div", { class: "diff", role: "region", "aria-label": f.path, tabindex: "0" });
    if (!lines) {
      pre.append(h("div", { class: "gap" }, tr("DiffTooBig")), ...String(f.after ?? "").split("\n").map((x) => h("div", { class: "add" }, x)));
      return { node: pre, add: (f.after ?? "").split("\n").length, del: (f.before ?? "").split("\n").length };
    }
    const keep = new Set();
    lines.forEach((l, k) => { if (l.type !== "same") for (let d = -3; d <= 3; d++) keep.add(k + d); });
    let skipped = 0;
    const flush = () => { if (skipped) pre.append(h("div", { class: "gap" }, tr("UnchangedLines", { n: skipped }))); skipped = 0; };
    lines.forEach((l, k) => {
      if (!keep.has(k)) { skipped++; return; }
      flush();
      pre.append(h("div", { class: l.type }, l.text));
    });
    flush();
    return { node: pre, add: lines.filter((l) => l.type === "add").length, del: lines.filter((l) => l.type === "del").length };
  }

  function proposalCard(p, sealed) {
    const sensitive = p.files.filter((f) => f.sensitive);
    const check = sensitive.length ? h("input", { type: "checkbox", id: "confirm-" + p.id }) : null;
    const result = h("p", { class: "result", role: "status" });
    const approve = h("button", { type: "button", class: "approve" }, tr("Approve"));
    const discard = h("button", { type: "button", class: "secondary discard" }, tr("Discard"));
    const card = h("section", { class: "proposal", "aria-label": tr("ProposalTitle") },
      h("h3", {}, tr("ProposalTitle")),
      p.summary && h("p", { class: "summary" }, p.summary),
      h("p", { class: "commitMsg" }, tr("CommitMessage") + ": ", h("span", { class: "mono" }, p.message)),
      p.files.map((f, k) => {
        const d = diffView(f);
        const tag = { create: tr("FileNew"), update: tr("FileChanged"), delete: tr("FileDeleted") }[f.action];
        return h("details", { class: "file", open: k < 3 ? true : null },
          h("summary", {}, h("span", { class: "path" }, f.path), h("span", { class: "tag" }, tag),
            f.sensitive ? h("span", { class: "tag sensitive" }, tr("SensitiveFile")) : null,
            h("span", { class: "counts" }, tr("Lines", { add: d.add, del: d.del }))),
          d.node);
      }),
      sensitive.length ? h("div", { class: "warnBox" }, tr("SensitiveWarning") + " (" + sensitive.map((f) => f.path).join(", ") + ")",
        h("label", { for: "confirm-" + p.id }, check, tr("ConfirmSensitive"))) : null,
      h("p", { class: "meta" }, tr("Expires")),
      h("div", { class: "proposalActions" }, approve, discard),
      result);
    const sync = () => { approve.disabled = !!check && !check.checked; };
    if (check) check.addEventListener("change", sync);
    sync();
    discard.addEventListener("click", () => { card.classList.add("done"); result.textContent = tr("Discarded"); });
    approve.addEventListener("click", async () => {
      approve.disabled = discard.disabled = true;
      result.className = "result"; result.textContent = tr("Committing");
      const { status, data } = await api("/api/agent-commit", { proposal: sealed, confirmSensitive: !!check?.checked });
      if (status === 200 && data.ok) {
        card.classList.add("done");
        result.className = "result ok";
        result.replaceChildren(tr("Committed") + " ",
          /^https:\/\/github\.com\//.test(data.url || "") ? h("a", { href: data.url, target: "_blank", rel: "noopener noreferrer" }, tr("ViewCommit")) : "");
      } else {
        result.className = "result err";
        // No clear answer (a 504 page, a 500, an empty body): the commit may have landed, so say to check first.
        // Approving again is safe either way: a commit that landed makes the proposal stale.
        const unclear = !data.error && status !== 0 && (status >= 500 || status === 200);
        result.textContent = tr("CommitFailed") + " " + (unclear ? tr("CommitUnknown") : reason(status, data));
        approve.disabled = discard.disabled = false; sync();
      }
    });
    return card;
  }

  // ---------- Wiring ----------
  $("composer").addEventListener("submit", submit);
  $("msgInput").addEventListener("input", grow);
  $("msgInput").addEventListener("click", () => { if (!isReady()) toNextStep(); });
  // Keyboards: Enter sends, Shift+Enter adds a line, Ctrl/Cmd+Enter also sends. Not while an input method is
  // composing text. Touch devices (pointer: coarse) keep Enter as a new line; the Send button sends.
  $("msgInput").addEventListener("keydown", (e) => {
    if (e.key !== "Enter" || e.isComposing || e.keyCode === 229) return;
    if (e.metaKey || e.ctrlKey || (!e.shiftKey && !e.altKey && !coarse())) submit(e);
  });
  $("cancelBtn").addEventListener("click", cancel);
  $("backBtn").addEventListener("click", () => { if (history.state?.agent) history.back(); else showTeam(); });
  $("newChatBtn").addEventListener("click", newChat);
  $("continueSetupBtn").addEventListener("click", () => { openChat(current || TEAM, { focus: false }); toNextStep(); });
  $("teamPreview").addEventListener("click", (e) => {
    const row = e.target.closest("[data-agent]");
    if (!row || e.metaKey || e.ctrlKey || e.shiftKey) return;
    e.preventDefault();
    openChat(row.dataset.agent);
  });
  $("readAloud").addEventListener("click", () => {
    const v = V(); if (!v) return;
    const on = !v.isOn();
    v.setOn(on);
    if (on) v.speak(tr("ReadAloudOn"), lang()); // this tap also unlocks audio on iPhone
    syncVoice();
  });
  $("changeVoiceBtn").addEventListener("click", openVoices);
  $("voiceDialog").addEventListener("close", () => { unsubVoices?.(); unsubVoices = null; syncVoice(); $("changeVoiceBtn").focus(); });
  $("micBtn").addEventListener("click", micClick);
  $("micCancel").addEventListener("click", () => $("micDialog").close());
  $("micStart").addEventListener("click", () => { V()?.setMicAccepted(true); $("micDialog").close(); dictate(); });
  $("micBtn").setAttribute("aria-label", tr("Mic"));
  window.addEventListener("popstate", () => {
    const id = hashAgent();
    if (id && known(id)) openChat(id, { push: false, focus: false }); else showTeam();
  });

  // Sign-in changes (or settles): re-check what's ready. Only a super_admin's browser asks the server.
  let lastUser;
  function onAuth(a) {
    const u = a.user?.id || null, key = u + "|" + a.role + "|" + a.ready;
    if (key === lastUser) return;
    lastUser = key;
    if (!u) { srv = null; live = null; $("setupBanner").hidden = true; renderTeam(); }
    if (u && a.role === "super_admin") checkServer();
    else { srv = null; renderChecklist(); if (current) openChat(current, { push: false, focus: false, show: $("consoleBody").classList.contains("chatting") }); }
  }

  (async () => {
    await loadTeam();
    renderTeam();
    const wanted = hashAgent();
    openChat(known(wanted) ? wanted : TEAM, { push: false, focus: false, show: !!wanted || !narrow() });
    if (narrow() && !wanted) $("consoleBody").classList.remove("chatting");
    renderChecklist();
    const a = auth();
    if (!a) return;
    a.onChange(onAuth);
    if (a.ready || a.configured) onAuth(a);
    // Sign-in never settled (for example the library didn't load): say step 1 couldn't be checked.
    setTimeout(() => { if (a.configured && !a.ready) { authTimedOut = true; renderChecklist(); } }, 15000);
  })();
})();
