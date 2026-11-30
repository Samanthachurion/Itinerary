// Italy Itinerary: read answers aloud and dictate, using the browser's own speech (no libraries).
// Exposes window.Voice. It holds no words for the page (i18n.js does) and never touches the DOM.
// Saved choices (on/off, voice name, mic sheet accepted) go through Store when store.js is loaded.
// Speaking and listening must be started from a tap (iOS). Dictation fills a box; it never sends.
(function () {
  const w = typeof window !== "undefined" ? window : globalThis;
  const mem = {}; // used only when store.js isn't loaded (lasts until reload)
  const hasStore = () => typeof Store !== "undefined" && Store && typeof Store.loadVoiceOn === "function";

  const synth = () => { try { return w.speechSynthesis || null; } catch { return null; } };
  const Utter = () => w.SpeechSynthesisUtterance || null;
  const Recog = () => w.SpeechRecognition || w.webkitSpeechRecognition || null;
  const base = (l) => String(l || "").toLowerCase().split(/[-_]/)[0]; // "en_US" and "en-US" are both "en"
  const pageLang = () => { try { return w.document.documentElement.lang || "en"; } catch { return "en"; } };

  // Text to say: drop code, links and markdown marks so the voice doesn't read symbols.
  function cleanText(text) {
    return String(text || "")
      .replace(/```[\s\S]*?(```|$)/g, " ")
      .replace(/`([^`]*)`/g, "$1")
      .replace(/!\[[^\]]*\]\([^)]*\)/g, " ")
      .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
      .replace(/(https?:\/\/|www\.)\S+/gi, " ")
      .replace(/^\s{0,3}#{1,6}\s+/gm, "")
      .replace(/^\s*>\s?/gm, "")
      .replace(/^\s*([-*+]|\d+[.)])\s+/gm, "")
      .replace(/^\s*\|?[\s:|-]{3,}\|?\s*$/gm, " ")
      .replace(/\|/g, ", ")
      .replace(/(\*\*|__|\*|_|~~)/g, "")
      .replace(/\s*\n\s*/g, ". ")
      .replace(/([.!?…])\s*\.\s/g, "$1 ")
      .replace(/\s+/g, " ").trim();
  }

  // Pieces of about 200 characters or less, cut at sentence ends (long speech can stop mid-way).
  function chunks(text, max = 200) {
    const out = [];
    for (const s of (text.match(/[^.!?…]+[.!?…]*\s*/g) || [])) {
      let part = s.trim();
      while (part.length > max) {
        let cut = part.lastIndexOf(" ", max); if (cut < max / 2) cut = max;
        out.push(part.slice(0, cut).trim()); part = part.slice(cut).trim();
      }
      if (!part) continue;
      const last = out.length - 1;
      if (last >= 0 && out[last].length + part.length < max && /[.!?…]$/.test(out[last])) out[last] += " " + part;
      else out.push(part);
    }
    return out;
  }

  const regionName = (lang, ui) => { // "Spanish (Spain)", from the browser's own language data
    try {
      const [l, r] = String(lang).replace("_", "-").split("-");
      const n = new Intl.DisplayNames([ui || "en"], { type: "language" });
      const rn = r ? new Intl.DisplayNames([ui || "en"], { type: "region" }).of(r.toUpperCase()) : "";
      return rn ? `${n.of(l)} (${rn})` : n.of(l);
    } catch { return String(lang); }
  };

  let gen = 0, held = [], recog = null, changeFns = [], hooked = false;

  function stopSpeaking() {
    gen++; held = [];
    const s = synth(); if (s) { try { s.cancel(); } catch {} }
  }

  function stopListening() {
    const r = recog; recog = null;
    if (r) { try { r.abort(); } catch {} }
  }

  function hookVoices() { // voices arrive late in Chrome: tell listeners when the list changes
    const s = synth(); if (hooked || !s) return; hooked = true;
    const fire = () => changeFns.slice().forEach((f) => { try { f(); } catch {} });
    if (s.addEventListener) s.addEventListener("voiceschanged", fire); else s.onvoiceschanged = fire;
  }

  const Voice = {
    canSpeak() { return !!synth() && !!Utter(); },
    canDictate() { return !!Recog(); },
    canListen() { return Voice.canDictate(); }, // alias for the older contract name

    isOn() { return hasStore() ? Store.loadVoiceOn() : !!mem.on; },
    setOn(on) { // call it from the switch's tap handler: that tap also unlocks audio on iOS
      if (hasStore()) Store.saveVoiceOn(!!on); else mem.on = !!on;
      if (!on) stopSpeaking();
    },
    getVoice() { return hasStore() ? Store.loadVoiceName() : mem.name || ""; },
    setVoice(name) { if (hasStore()) Store.saveVoiceName(name || ""); else mem.name = name || ""; },
    micAccepted() { return hasStore() ? Store.loadMicOk() : !!mem.mic; },
    setMicAccepted(ok) { if (hasStore()) Store.saveMicOk(!!ok); else mem.mic = !!ok; },

    // Voices for a language ("en", "es-ES"; none = the page language), default first, then by name.
    // Each: { name, lang, label ("Spanish (Spain)"), isDefault, isLocal, selected }. isLocal false = may be online.
    // lang "*" lists every voice. Returns [] until the browser has loaded its voices (see onVoicesChanged).
    listVoices(lang) {
      const s = synth(); if (!s) return [];
      hookVoices();
      let all = []; try { all = Array.from(s.getVoices() || []); } catch {}
      const want = lang === "*" ? null : base(lang || pageLang()), saved = Voice.getVoice();
      return all.filter((v) => !want || base(v.lang) === want)
        .sort((a, b) => (!!b.default - !!a.default) || String(a.name).localeCompare(b.name))
        .map((v) => ({ name: v.name, lang: v.lang, label: regionName(v.lang, pageLang()),
          isDefault: !!v.default, isLocal: v.localService !== false, selected: v.name === saved }));
    },
    // Calls fn when the browser's voice list changes. Returns a function that stops listening.
    onVoicesChanged(fn) {
      hookVoices(); changeFns.push(fn);
      return () => { changeFns = changeFns.filter((f) => f !== fn); };
    },

    // Say text. Needs the switch on, unless opts.force (a per-answer Listen button or "Hear {voice}").
    // opts: { force, voice (name, for samples), onStart, onEnd, onError }. Returns true if speech started.
    // onEnd runs once at the natural end only (not after stop()). onError("failed") if the browser refuses.
    // Call from a tap handler. Markdown, links and code are not read.
    speak(text, lang, opts = {}) {
      const s = synth(), U = Utter();
      if (!s || !U || (!opts.force && !Voice.isOn())) return false;
      const parts = chunks(cleanText(text)); if (!parts.length) return false;
      stopListening(); stopSpeaking(); // the mic mustn't hear the speaker; a new answer replaces the old
      const my = gen, language = lang || pageLang();
      const name = opts.voice || Voice.getVoice();
      let all = []; try { all = Array.from(s.getVoices() || []); } catch {}
      const pool = all.filter((v) => base(v.lang) === base(language)).sort((a, b) => !!b.default - !!a.default);
      const chosen = pool.find((v) => v.name === name) || (opts.voice ? all.find((v) => v.name === name) : null) || pool[0] || null; // else the language's default
      let i = 0, started = false;
      const next = () => {
        if (my !== gen) return;
        if (i >= parts.length) { held = []; if (opts.onEnd) opts.onEnd(); return; }
        const u = new U(parts[i++]); held.push(u); // keep a reference: some browsers drop it mid-speech
        u.lang = chosen ? chosen.lang : language;
        if (chosen) u.voice = chosen;
        u.onstart = () => { if (!started && my === gen) { started = true; if (opts.onStart) opts.onStart(); } };
        u.onend = next;
        u.onerror = (e) => {
          if (my !== gen) return;
          if (e && (e.error === "interrupted" || e.error === "canceled")) return;
          stopSpeaking(); if (opts.onError) opts.onError("failed");
        };
        try { s.speak(u); } catch { stopSpeaking(); if (opts.onError) opts.onError("failed"); }
      };
      next(); return true;
    },
    stop() { stopSpeaking(); stopListening(); }, // new send, Cancel, New chat: stops speech and dictation
    stopSpeaking, stopListening,
    isSpeaking() { const s = synth(); return !!s && (s.speaking || s.pending); },

    // Dictate one phrase. onText(fullTranscriptSoFar, isFinal) fills the box; this never sends.
    // onState(state): "listening", "idle" (always last), or an error code: "denied", "no-speech", "network",
    // "no-mic", "language", "unsupported", "error". lang: "es"/"en" become "es-ES"/"en-US"; default page language.
    // opts.onDeviceOnly asks for on-device recognition where the browser supports it. Call from a tap.
    dictate(onText, onState, lang, opts = {}) {
      const R = Recog(), say = (s) => { try { if (onState) onState(s); } catch {} };
      if (!R) { say("unsupported"); return false; }
      stopSpeaking(); stopListening();
      let r; try { r = new R(); } catch { say("unsupported"); return false; }
      recog = r;
      const l = lang || pageLang();
      r.lang = { en: "en-US", es: "es-ES" }[l] || l;
      r.interimResults = true; r.continuous = false; r.maxAlternatives = 1;
      if (opts.onDeviceOnly && "processLocally" in r) r.processLocally = true;
      r.onstart = () => say("listening");
      r.onresult = (e) => {
        const res = Array.from(e.results || []);
        const last = res[res.length - 1];
        try { if (onText) onText(res.map((x) => x[0].transcript).join(""), !!(last && last.isFinal)); } catch {}
      };
      r.onerror = (e) => {
        const code = e && e.error, map = { "not-allowed": "denied", "service-not-allowed": "denied",
          "no-speech": "no-speech", "network": "network", "audio-capture": "no-mic", "language-not-supported": "language" };
        if (code === "aborted") return;
        say(map[code] || "error");
      };
      r.onend = () => { if (recog === r) recog = null; say("idle"); };
      try { r.start(); } catch { recog = null; say("error"); say("idle"); return false; }
      return true;
    },
    isListening() { return !!recog; },
    // exposed for tests and for console.js if it needs the exact spoken text
    _clean: cleanText, _chunks: chunks,
  };

  w.addEventListener && w.addEventListener("pagehide", () => stopSpeaking()); // leaving the page: be quiet
  w.Voice = Voice;
})();
