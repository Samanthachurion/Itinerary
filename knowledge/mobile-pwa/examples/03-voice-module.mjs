// Tests the REAL store.js and voice.js in Node (vm sandbox) with fake speechSynthesis / SpeechRecognition.
import vm from "node:vm";
import { readFileSync } from "node:fs";
import { ok, done, ROOT } from "../../_tools/app.mjs";

const src = (f) => readFileSync(ROOT + f, "utf8");
const mem = () => { const m = {}; return { m, getItem: (k) => (k in m ? m[k] : null), setItem: (k, v) => { m[k] = String(v); } }; };
class Utt { constructor(text) { this.text = text; } }
class FakeRec {
  static last; constructor() { FakeRec.last = this; }
  start() { this.onstart(); } abort() { this.aborted = true; this.onend(); }
}
function fakeSynth(list) {
  return { spoken: [], cancels: 0, getVoices: () => list, cancel() { this.cancels++; },
    speak(u) { this.spoken.push(u); }, addEventListener(n, f) { this.fire = f; } };
}
// Loads store.js (optional) then voice.js in one sandbox, like two <script> tags.
function load({ synth, Recognition, storage, withStore = true, lang = "en" }) {
  const win = { speechSynthesis: synth, SpeechSynthesisUtterance: synth && Utt, SpeechRecognition: Recognition,
    document: { documentElement: { lang } }, addEventListener(n, f) { (this.ev ||= {})[n] = f; } };
  const ctx = vm.createContext({ window: win, localStorage: storage, Intl });
  if (withStore) vm.runInContext(src("store.js"), ctx);
  vm.runInContext(src("voice.js"), ctx);
  return { V: win.Voice, win };
}
const voices = [
  { name: "Samantha", lang: "en-US", default: true, localService: true },
  { name: "Daniel", lang: "en-GB", default: false, localService: false },
  { name: "Monica", lang: "es-ES", default: false, localService: true },
  { name: "Paulina", lang: "es_MX", default: true, localService: true },
];
const finish = (synth) => { const u = synth.spoken[synth.spoken.length - 1]; u.onend(); };

// 1. voice lists, choice per language, saved through Store
let synth = fakeSynth(voices), storage = mem(), { V, win } = load({ synth, storage });
ok(V.listVoices("en")[0].name === "Samantha" && V.listVoices("es")[0].name === "Paulina", "default voice is first (es_MX underscore handled)");
ok(V.listVoices("es").length === 2 && V.listVoices("en-US").length === 2 && V.listVoices("*").length === 4, "filtered by language only; * lists all");
ok(V.listVoices("es")[1].label.includes("Spanish") && V.listVoices("en")[1].isLocal === false, "label with region, online flag");
V.setVoice("Monica"); ok(storage.m["italy-itinerary-voice-name"] === "Monica" && V.getVoice() === "Monica", "voice name saved under its Store key");
ok(V.listVoices("es").find((v) => v.name === "Monica").selected, "selected flag follows the saved voice");

// 2. off by default; speaking needs the switch (or force for Listen / Hear)
ok(V.isOn() === false && V.speak("Ciao", "es") === false && synth.spoken.length === 0, "nothing is spoken while the switch is off");
ok(V.speak("Hola", "es", { force: true }) && synth.spoken[0].voice.name === "Monica" && synth.spoken[0].lang === "es-ES", "Listen works with the switch off, uses the saved voice");
V.setOn(true); ok(storage.m["italy-itinerary-voice-on"] === "1" && V.isOn(), "switch saved in Store");
ok(V.speak("Hello", "en") && synth.spoken.at(-1).voice.name === "Samantha", "saved Spanish voice ignored for English");
ok(V.speak("Sample", "en", { force: true, voice: "Daniel" }) && synth.spoken.at(-1).voice.name === "Daniel", "Hear {voice} sample uses the named voice");

// 3. what is spoken: markdown, URLs, code stripped; long text split; onEnd once at the real end
const md = "## Title\n**Visit** the [Colosseum](https://x.test/a) at https://example.com/maps now.\n- first `thing`\n```js\nconst a = 1;\n```\nDone.";
const clean = V._clean(md);
ok(!/[#*`\[\]]|http|const a/.test(clean) && /Visit the Colosseum/.test(clean) && /first thing/.test(clean), "markdown, links and code blocks are not read: " + clean);
const long = Array.from({ length: 40 }, (_, i) => `Sentence number ${i} is here.`).join(" ");
const cs = V._chunks(long); ok(cs.length > 4 && cs.every((c) => c.length <= 200) && cs.join(" ") === long, "long text splits at sentences, each piece <= 200");
ok(V._chunks("x".repeat(450)).every((c) => c.length <= 200), "a sentence with no stops is still cut");
synth = fakeSynth(voices); ({ V, win } = load({ synth, storage: mem() })); V.setOn(true);
let ended = 0, err = null; V.speak(long, "en", { onEnd: () => ended++, onError: (e) => (err = e) });
ok(synth.spoken.length === 1, "pieces are queued one at a time");
let n = 0; while (synth.spoken.length > n && ended === 0 && n < 50) { n = synth.spoken.length; finish(synth); }
ok(ended === 1 && synth.spoken.length === cs.length, "onEnd fires once after the last piece");

// 4. stop: new send / Cancel / switch off / pagehide / dictation start; stopped speech never calls onEnd
synth = fakeSynth(voices); ({ V, win } = load({ synth, storage: mem(), Recognition: FakeRec })); V.setOn(true);
ended = 0; V.speak("One. Two. " + "x ".repeat(150) + ". Three.", "en", { onEnd: () => ended++ });
let c = synth.cancels; V.stop(); ok(synth.cancels === c + 1, "stop() cancels speech");
synth.spoken[0].onend(); ok(ended === 0 && synth.spoken.length === 1, "an old piece ending after stop() does nothing");
V.speak("Again", "en"); c = synth.cancels; V.setOn(false); ok(synth.cancels === c + 1, "turning the switch off cancels speech");
V.setOn(true); V.speak("Again", "en"); c = synth.cancels; win.ev.pagehide(); ok(synth.cancels === c + 1, "pagehide cancels speech");
V.speak("A", "en"); V.dictate(() => {}, () => {}); ok(synth.cancels > c + 1, "starting dictation stops speech first");
V.speak("B", "en"); ok(FakeRec.last.aborted, "speaking stops dictation first");
V.speak("C", "en", { onError: (e) => (err = e) }); synth.spoken.at(-1).onerror({ error: "interrupted" }); ok(err === null, "interrupted/canceled errors are ignored");
synth.spoken.at(-1).onerror({ error: "synthesis-failed" }); ok(err === "failed", "a real failure reports 'failed' (show Listen fallback)");

// 5. fallbacks: voices load late, none at all, no speech, no recognition, no store, storage that throws
synth = fakeSynth([]); ({ V } = load({ synth, storage: mem(), lang: "es" })); V.setOn(true);
let changed = 0; const off = V.onVoicesChanged(() => changed++); V.listVoices(); synth.fire(); off(); synth.fire();
ok(V.listVoices().length === 0 && changed === 1, "voices arrive late: onVoicesChanged fires, unsubscribe works");
ok(V.speak("Hola") === true && synth.spoken[0].lang === "es" && !synth.spoken[0].voice, "no voices yet: speaks with the browser default for the page language");
({ V } = load({ synth: undefined, storage: mem() }));
ok(!V.canSpeak() && !V.canDictate() && V.speak("x") === false && V.listVoices().length === 0, "no speechSynthesis: safe no-ops, mic hidden");
let state = null; ok(V.dictate(() => {}, (s) => (state = s)) === false && state === "unsupported", "no recognition: reports unsupported");
({ V } = load({ synth: fakeSynth(voices), storage: mem(), withStore: false }));
ok(V.isOn() === false, "off without store.js"); V.setOn(true); V.setVoice("Daniel"); ok(V.isOn() && V.getVoice() === "Daniel", "works in memory without store.js");
const broken = { getItem() { throw new Error("private"); }, setItem() { throw new Error("full"); } };
({ V } = load({ synth: fakeSynth(voices), storage: broken })); V.setOn(true);
ok(V.isOn() === false && V.getVoice() === "" && V.micAccepted() === false, "storage that throws means off, no crash");

// 6. dictation fills text, never sends
({ V } = load({ synth: fakeSynth(voices), Recognition: FakeRec, storage: mem(), lang: "es" }));
ok(V.canDictate() && V.canListen(), "mic available when SpeechRecognition exists");
let text = "", fin = false, states = []; V.dictate((t, f) => { text = t; fin = f; }, (s) => states.push(s));
ok(FakeRec.last.lang === "es-ES" && FakeRec.last.interimResults && !FakeRec.last.continuous, "es becomes es-ES, interim results, one phrase");
FakeRec.last.onresult({ results: [Object.assign([{ transcript: "qué ver en Roma" }], { isFinal: true })] });
ok(text === "qué ver en Roma" && fin === true, "transcript goes to the box");
FakeRec.last.onend(); ok(states.join() === "listening,idle", "state goes listening then idle");
for (const [code, want] of [["not-allowed", "denied"], ["service-not-allowed", "denied"], ["no-speech", "no-speech"], ["network", "network"], ["audio-capture", "no-mic"], ["language-not-supported", "language"], ["weird", "error"]]) {
  V.dictate(() => {}, (s) => (state = s)); FakeRec.last.onerror({ error: code }); ok(state === want, `${code} becomes ${want}`);
}
states = []; V.dictate(() => {}, (s) => states.push(s)); const r = FakeRec.last; V.stop(); ok(r.aborted && !V.isListening(), "stop() aborts listening");
V.dictate(() => {}, () => {}, "en", { onDeviceOnly: true }); ok(FakeRec.last.lang === "en-US", "en becomes en-US");
V.setMicAccepted(true); ok(V.micAccepted(), "mic sheet accepted is remembered");
done();
