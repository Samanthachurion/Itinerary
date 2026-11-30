// Design proof for voice.js (not the real file). A small voice helper takes its browser parts as
// arguments, so it runs here with fake speechSynthesis / SpeechRecognition objects, no browser.
import { ok, done } from "../../_tools/app.mjs";

const KEY_ON = "italy-itinerary-voice-on", KEY_NAME = "italy-itinerary-voice-name";

function createVoice({ synth, Recognition, Utterance, storage, uiLang }) {
  const get = (k) => { try { return storage.getItem(k); } catch { return null; } };
  const set = (k, v) => { try { storage.setItem(k, v); } catch {} };
  const base = (l) => String(l || "").toLowerCase().split(/[-_]/)[0];
  const listVoices = (lang = uiLang) =>
    (synth ? synth.getVoices() : []).filter((v) => base(v.lang) === base(lang))
      .sort((a, b) => (b.default - a.default) || a.name.localeCompare(b.name));
  const pick = (lang = uiLang) => {
    const list = listVoices(lang), saved = get(KEY_NAME);
    return list.find((v) => v.name === saved) || list[0] || null; // null: browser default for lang
  };
  let recog = null;
  return {
    canSpeak: () => !!synth && !!Utterance,
    canDictate: () => !!Recognition,
    isOn: () => get(KEY_ON) === "1",
    setOn(on) { set(KEY_ON, on ? "1" : "0"); if (!on && synth) synth.cancel(); },
    setVoice(name) { set(KEY_NAME, name); },
    listVoices, pick,
    speak(text, lang = uiLang) { // call from a tap handler (iOS needs a user gesture)
      if (!this.canSpeak() || !this.isOn() || !text) return false;
      synth.cancel();
      const u = new Utterance(text); u.lang = lang;
      const v = pick(lang); if (v) u.voice = v;
      synth.speak(u); return true;
    },
    stop() { if (synth) synth.cancel(); if (recog) { recog.abort(); recog = null; } },
    dictate(onText, onState, lang = uiLang) { // onText fills the box; it never sends
      if (!Recognition) { onState("unsupported"); return false; }
      const r = (recog = new Recognition());
      r.lang = lang; r.interimResults = true; r.continuous = false;
      r.onstart = () => onState("listening");
      r.onresult = (e) => onText(Array.from(e.results).map((x) => x[0].transcript).join(""), e.results[e.results.length - 1].isFinal);
      r.onerror = (e) => onState(e.error === "not-allowed" || e.error === "service-not-allowed" ? "denied" : e.error);
      r.onend = () => { recog = null; onState("idle"); };
      r.start(); return true;
    },
  };
}

const voices = [
  { name: "Samantha", lang: "en-US", default: true }, { name: "Daniel", lang: "en-GB", default: false },
  { name: "Monica", lang: "es-ES", default: false }, { name: "Paulina", lang: "es_MX", default: true },
];
const mem = () => { const m = {}; return { getItem: (k) => (k in m ? m[k] : null), setItem: (k, v) => { m[k] = String(v); } }; };
function fakeSynth(list) {
  return { spoken: [], cancels: 0, getVoices: () => list, cancel() { this.cancels++; }, speak(u) { this.spoken.push(u); } };
}
class Utt { constructor(text) { this.text = text; } }
class FakeRec {
  static last; constructor() { FakeRec.last = this; }
  start() { this.onstart(); } abort() { this.aborted = true; this.onend(); }
}

// 1. voice choice per language
let synth = fakeSynth(voices), v = createVoice({ synth, Utterance: Utt, storage: mem(), uiLang: "en" });
ok(v.pick("en").name === "Samantha", "English picks the default en voice");
ok(v.pick("es").name === "Paulina", "Spanish picks the default es voice (es_MX underscore handled)");
ok(v.listVoices("es").length === 2 && v.listVoices("en-US").length === 2, "list is filtered by language only");
v.setVoice("Monica"); ok(v.pick("es").name === "Monica", "saved voice wins when it matches the language");
ok(v.pick("en").name === "Samantha", "saved voice for another language is ignored");

// 2. switch is off by default, speaking needs it on
ok(v.speak("Ciao") === false && synth.spoken.length === 0, "nothing is spoken while the switch is off");
v.setOn(true); ok(v.speak("Hello") && synth.spoken[0].voice.name === "Samantha" && synth.spoken[0].lang === "en", "speaks with chosen voice and lang");
v.speak("Again"); ok(synth.cancels >= 2 && synth.spoken.length === 2, "a new answer cancels the old one first");

// 3. stop on cancel and when switched off
const before = synth.cancels; v.stop(); ok(synth.cancels === before + 1, "stop() cancels speech");
v.setOn(false); ok(synth.cancels === before + 2, "turning the switch off cancels speech");

// 4. fallbacks: no voices, no speech at all, no recognition, storage that throws
const none = createVoice({ synth: fakeSynth([]), Utterance: Utt, storage: mem(), uiLang: "es" }); none.setOn(true);
ok(none.pick() === null && none.speak("Hola") === true, "no voices yet: still speaks with the browser default");
const bare = createVoice({ synth: undefined, Utterance: undefined, storage: mem(), uiLang: "en" });
ok(!bare.canSpeak() && !bare.canDictate() && bare.speak("x") === false, "no speechSynthesis: speak is a safe no-op, mic hidden");
let state = null; ok(bare.dictate(() => {}, (s) => (state = s)) === false && state === "unsupported", "no recognition: reports unsupported");
const broken = { getItem() { throw new Error("private"); }, setItem() { throw new Error("full"); } };
ok(createVoice({ synth, Utterance: Utt, storage: broken, uiLang: "en" }).isOn() === false, "storage that throws means off, no crash");

// 5. dictation fills text, never sends
const d = createVoice({ synth, Recognition: FakeRec, Utterance: Utt, storage: mem(), uiLang: "es" });
let text = "", sent = 0, states = []; d.dictate((t) => (text = t), (s) => states.push(s));
ok(FakeRec.last.lang === "es" && FakeRec.last.interimResults === true && FakeRec.last.continuous === false, "recognition uses UI language, interim results, one phrase");
FakeRec.last.onresult({ results: [Object.assign([{ transcript: "qué ver en Roma" }], { isFinal: true })] });
ok(text === "qué ver en Roma" && sent === 0, "transcript goes to the box and nothing is sent");
FakeRec.last.onend(); ok(states.join() === "listening,idle", "state goes listening then idle");
d.dictate(() => {}, (s) => (state = s)); FakeRec.last.onerror({ error: "not-allowed" }); ok(state === "denied", "not-allowed becomes a denied state");
d.dictate(() => {}, () => {}); const r = FakeRec.last; d.stop(); ok(r.aborted, "stop() aborts listening");
done();
