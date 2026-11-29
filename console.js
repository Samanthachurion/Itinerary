// Agent Console (agents.html): the team list, a chat with any agent, and reviewing proposed changes.
// Only for super_admin. Hiding things here is cosmetic: every /api/ function checks the sign-in token and the
// role on every request. Security: text from agents and files is untrusted, so it goes into the page only with
// textContent (no innerHTML in this file). Chats are kept in memory only and end when the page is closed.
// Words come from i18n.js (keys starting with "console").

(() => {
  const $ = (id) => document.getElementById(id);
  const tr = (key, values) => t("console" + key, values);
  const auth = () => window.ItineraryAuth;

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

  let agents = [], current = null;
  const chats = new Map(); // agent id -> { messages: [{ role, content }], nodes: [] }

  // ---------- Who may use the console ----------
  function gate(kind, extra = {}) {
    $("consoleBody").hidden = true;
    const g = $("gate"); g.hidden = false;
    const actions = $("gateActions"); actions.replaceChildren();
    const texts = {
      loading: [tr("Loading"), ""],
      notSetUp: [tr("NotSetUpTitle"), extra.text || tr("NotSetUp")],
      signedOut: [tr("SignedOutTitle"), tr("SignedOut")],
      notAdmin: [tr("NotAdminTitle"), tr("NotAdmin", { email: auth()?.user?.email || "" })],
      offline: [tr("OfflineTitle"), extra.text || tr("Offline")],
    }[kind];
    $("gateTitle").textContent = texts[0];
    $("gateText").textContent = texts[1];
    if (kind === "notSetUp") actions.append(h("a", { class: "btnLink", href: "guide/" }, tr("OpenGuide")));
    if (kind === "signedOut") actions.append(h("button", { type: "button", id: "gateSignIn", onclick: () => auth()?.openSignIn() }, tr("SignIn")));
    if (kind === "offline") actions.append(h("button", { type: "button", onclick: load }, tr("TryAgain")));
  }

  async function api(path, body) {
    const token = await auth()?.accessToken();
    if (!token) return { status: 401, data: { ok: false, code: "signed_out" } };
    let res;
    try {
      res = await fetch(path, {
        method: body ? "POST" : "GET",
        headers: { authorization: `Bearer ${token}`, ...(body ? { "content-type": "application/json" } : {}) },
        body: body ? JSON.stringify(body) : undefined,
      });
    } catch { return { status: 0, data: { ok: false, code: "offline" } }; }
    const data = await res.json().catch(() => ({ ok: false, code: "bad_response" }));
    return { status: res.status, data };
  }

  async function load() {
    gate("loading");
    const a = auth();
    if (!a?.configured) return gate(a?.failed ? "offline" : "notSetUp");
    if (!a.user) return gate("signedOut");
    const { status, data } = await api("/api/agents");
    if (status === 401) return gate("signedOut");
    if (status === 403) return gate("notAdmin");
    if (status === 503 && data.code !== "secret_key") return gate("notSetUp", { text: data.error });
    if (status !== 200 || !Array.isArray(data.agents)) return gate("offline", { text: status === 0 ? "" : data.error });
    agents = data.agents;
    const missing = data.setup?.missing || [];
    $("setupBanner").hidden = !missing.length;
    $("setupBanner").textContent = missing.length ? tr("ServerSetup", { names: missing.join(", ") }) : "";
    $("gate").hidden = true;
    $("consoleBody").hidden = false;
    renderTeam();
    const wanted = decodeURIComponent(location.hash.slice(1));
    openChat(agents.some((x) => x.id === wanted) ? wanted : agents.find((x) => x.id === "orchestrator")?.id || agents[0]?.id, { push: false, focus: false, show: !!wanted });
  }

  // ---------- The team ----------
  function renderTeam() {
    $("agentList").replaceChildren(...agents.map((a) => {
      const docs = a.knowledge.filter((k) => k.kind === "doc"), examples = a.knowledge.filter((k) => k.kind === "example");
      return h("article", { class: "agentCard" + (a.id === current ? " current" : ""), "data-agent": a.id, "aria-labelledby": "name-" + a.id },
        h("div", { class: "agentTop" },
          h("h3", { class: "agentName", id: "name-" + a.id }, a.name),
          h("span", { class: "agentId mono" }, a.id),
          h("span", { class: "chip " + a.model }, a.model)),
        a.personality && h("p", { class: "personality" }, a.personality),
        h("p", { class: "job" }, a.description),
        h("details", {},
          h("summary", {}, tr("Knowledge", { docs: docs.length, examples: examples.length }), " · ", tr("Skills", { n: a.skills.length })),
          h("ul", {}, a.knowledge.map((k) => h("li", {},
            h("span", { class: "mono" }, k.path.split("/").pop()), " — ", k.title,
            k.source && /^https:\/\//.test(k.source) ? [" (", h("a", { href: k.source, target: "_blank", rel: "noopener noreferrer" }, tr("Source")), ")"] : null))),
          a.skills.length ? h("p", {}, a.skills.join(", ")) : null),
        h("button", { type: "button", class: "chatBtn", onclick: () => openChat(a.id) }, tr("ChatWith", { name: a.name })));
    }));
  }

  // ---------- Chat ----------
  function chatFor(id) {
    if (!chats.has(id)) chats.set(id, { messages: [], nodes: [] });
    return chats.get(id);
  }

  function openChat(id, { push = true, focus = true, show = true } = {}) {
    const a = agents.find((x) => x.id === id);
    if (!a) return;
    current = id;
    document.querySelectorAll(".agentCard").forEach((c) => c.classList.toggle("current", c.dataset.agent === id));
    $("chatTitle").textContent = a.name;
    $("chatModel").textContent = a.model;
    $("chatModel").className = "chip " + a.model;
    $("msgLabel").textContent = tr("MessageLabel", { name: a.name });
    $("msgInput").setAttribute("aria-label", tr("MessageLabel", { name: a.name }));
    renderLog();
    if (show) $("consoleBody").classList.add("chatting");
    if (push && location.hash.slice(1) !== id) history.pushState({ agent: id }, "", "#" + encodeURIComponent(id));
    if (focus) $("msgInput").focus();
  }

  function showTeam() {
    $("consoleBody").classList.remove("chatting");
    const card = document.querySelector(`.agentCard[data-agent="${CSS.escape(current || "")}"] .chatBtn`);
    if (card) card.focus();
  }

  function renderLog() {
    const a = agents.find((x) => x.id === current), c = chatFor(current);
    $("log").replaceChildren(...(c.nodes.length ? c.nodes : [h("p", { class: "empty muted" }, tr("EmptyChat", { name: a?.name || "" }))]));
    $("log").scrollTop = $("log").scrollHeight;
  }

  function add(id, node) {
    chatFor(id).nodes.push(node);
    if (id === current) { renderLog(); }
  }

  let busy = false;
  async function send(e) {
    e.preventDefault();
    const input = $("msgInput"), text = input.value.trim();
    if (!text || busy || !current) return;
    const id = current, a = agents.find((x) => x.id === id), c = chatFor(id);
    busy = true; $("sendBtn").disabled = true;
    c.messages.push({ role: "user", content: text });
    const mine = h("div", { class: "bubble user" }, text);
    add(id, mine);
    input.value = ""; grow();
    $("chatStatus").textContent = tr("Thinking", { name: a.name });
    const { status, data } = await api("/api/agent-chat", { agent: id, messages: c.messages });
    $("chatStatus").textContent = "";
    busy = false; $("sendBtn").disabled = false;
    if (status !== 200 || !data.ok) {
      c.messages.pop();
      if (!input.value) { input.value = text; grow(); }
      add(id, h("div", { class: "bubble err", role: "alert" }, tr("SendFailed") + " " + (data.error || (status === 0 ? tr("Offline") : ""))));
      if (status === 401) gate("signedOut");
      if (status === 403) gate("notAdmin");
      return;
    }
    const notes = { time: tr("NoteTime"), max_tokens: tr("NoteLength"), refusal: tr("NoteRefusal") };
    const reply = data.reply || "";
    const meta = [data.filesRead?.length ? tr("ReadFiles", { files: data.filesRead.join(", ") }) : "", ...(data.notes || []).map((n) => notes[n] || "")].filter(Boolean);
    const proposal = data.proposal ? decodeProposal(data.proposal) : null;
    c.messages.push({ role: "assistant", content: reply || (proposal ? `I proposed changes: ${proposal.summary || proposal.message}` : "…") });
    add(id, h("div", { class: "bubble agent" }, reply || "…", meta.length ? h("div", { class: "meta" }, meta.join(" · ")) : null));
    if (proposal) add(id, proposalCard(proposal, data.proposal));
  }

  function newChat() {
    if (!current) return;
    chats.set(current, { messages: [], nodes: [] });
    renderLog();
    $("msgInput").focus();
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
        result.textContent = tr("CommitFailed") + " " + (data.error || tr("Offline"));
        approve.disabled = discard.disabled = false; sync();
      }
    });
    return card;
  }

  // ---------- Wiring ----------
  function grow() { const el = $("msgInput"); el.style.height = "auto"; el.style.height = Math.min(el.scrollHeight, window.innerHeight * 0.4) + "px"; }
  $("composer").addEventListener("submit", send);
  $("msgInput").addEventListener("input", grow);
  $("msgInput").addEventListener("keydown", (e) => { if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) send(e); });
  $("backBtn").addEventListener("click", () => { if (history.state?.agent) history.back(); else showTeam(); });
  $("newChatBtn").addEventListener("click", newChat);
  window.addEventListener("popstate", () => {
    const id = decodeURIComponent(location.hash.slice(1));
    if (id && agents.some((x) => x.id === id)) openChat(id, { push: false, focus: false }); else showTeam();
  });

  // Wait for sign-in to settle, then load; reload when someone signs in or out.
  let lastUser;
  function onAuth(a) {
    if (!a.ready && a.configured) return;
    const u = a.user?.id || null;
    if (u === lastUser && agents.length) return;
    lastUser = u;
    load();
  }
  const a = auth();
  if (!a || !a.configured && !String(window.SUPABASE_URL || "").trim()) { gate("notSetUp"); return; }
  a.onChange(onAuth);
  if (a.ready) onAuth(a);
  // Sign-in never started (for example config.js has a secret key, which auth.js refuses): say it isn't set up.
  setTimeout(() => { if (!auth()?.ready) gate(auth()?.configured ? "offline" : "notSetUp"); }, 15000);
})();
