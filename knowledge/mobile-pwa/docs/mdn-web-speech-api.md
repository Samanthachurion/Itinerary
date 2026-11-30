# Web Speech API: speaking and dictating

- Sources (NOT reachable from this sandbox on 2026-11-30; `developer.mozilla.org` did not resolve):
  - https://developer.mozilla.org/en-US/docs/Web/API/SpeechSynthesis
  - https://developer.mozilla.org/en-US/docs/Web/API/SpeechSynthesisUtterance
  - https://developer.mozilla.org/en-US/docs/Web/API/SpeechRecognition
  - https://developer.mozilla.org/en-US/docs/Web/API/Web_Speech_API/Using_the_Web_Speech_API
- Retrieved: **not retrieved**. Written from memory (Nico, 2026-11-30). Re-check each link and the browser
  tables before voice.js ships; fix this note then. Allow `developer.mozilla.org` in the session network settings.

## Speaking (SpeechSynthesis)
- `window.speechSynthesis`: `speak(utterance)`, `cancel()`, `pause()`, `resume()`, `getVoices()`, `speaking`, `pending`.
- `new SpeechSynthesisUtterance(text)`: `lang` (BCP 47, "en-US", "es-ES"), `voice` (a `SpeechSynthesisVoice`),
  `rate` (0.1 to 10, default 1), `pitch` (0 to 2, default 1), `volume` (0 to 1). Events: `start`, `end`, `error`, `boundary`.
- A voice has `name`, `lang`, `default`, `localService`, `voiceURI`. Android Chrome and some others use `en_US`
  with an underscore: compare the part before `-` or `_`.
- `getVoices()` may return `[]` at first. Voices load late: listen to `speechSynthesis.onvoiceschanged` (event
  `voiceschanged`) and read again. Safari often has them at once; Chrome fires the event later.
- Utterances queue. Call `cancel()` before a new `speak()` so a new answer doesn't wait behind the old one.
- iOS Safari and many mobile browsers only start speech from a user gesture (a tap). Speak the first time
  inside the tap handler; later calls usually work. Speech may also stop when the tab is hidden.
- Long text: Chrome can cut off very long utterances (about 15 s on some desktop voices). Split by sentence.
- Browser support: Chrome/Edge/Safari (macOS and iOS)/Firefox all have `speechSynthesis`. Voice lists differ
  per device; the user picks from what the device has (so "Athena" style names won't exist everywhere).

## Dictating (SpeechRecognition)
- Constructor: `window.SpeechRecognition || window.webkitSpeechRecognition`. Properties: `lang`, `continuous`
  (default false), `interimResults` (default false), `maxAlternatives`. Methods: `start()`, `stop()`, `abort()`.
- Events: `start`, `audiostart`, `speechstart`, `result` (`event.results[i][0].transcript`, `results[i].isFinal`),
  `nomatch`, `error` (`event.error`), `end`.
- Errors: `not-allowed` (mic permission denied), `service-not-allowed` (browser blocks the speech service,
  or the page policy blocks it), `no-speech`, `audio-capture` (no mic), `network`, `aborted`, `language-not-supported`.
- Needs a secure context (HTTPS; localhost is fine) and a tap to start. The browser asks for the microphone
  once; a denial sticks until the user changes site settings.
- Support: Chrome and Edge (desktop, Android): yes, as `webkitSpeechRecognition`. Safari: partial/prefixed on macOS
  and recent iOS, depends on Siri/Dictation being on; unreliable. Firefox: no (off by default). So: feature-detect,
  and hide the mic button when missing. Never assume.
- Privacy: in Chrome the audio is sent to Google's server to be turned into text; Safari uses Apple's service.
  Newer spec text adds `processLocally` and `SpeechRecognition.available()/install()` for on-device packs, but
  support is very new: feature-detect, don't rely on it. Tell the user in the UI that dictation may send audio
  to the browser maker, and keep the transcript in the question box for the user to review.

## Permissions-Policy
- Source: https://developer.mozilla.org/en-US/docs/Web/HTTP/Headers/Permissions-Policy/microphone (not reachable; from memory).
- `microphone` default allowlist is `self`. Our `_headers` sets `Permissions-Policy: camera=(), microphone=(), geolocation=()`
  on every page, which **blocks the microphone** (the recognition fails with `not-allowed` or `service-not-allowed`
  before any prompt). Needed for the Agent Console only: `microphone=(self)` for `/agents` and `/agents.html`.
- Netlify `_headers`: a later matching rule adds to earlier ones, and the same header name is combined, not replaced.
  So the site-wide `/*` rule can't simply be overridden. Dario must restructure: keep `camera=(), geolocation=()`
  on `/*` only if the rules don't duplicate `Permissions-Policy`, or give each path its own full line. Test the live
  response header with `curl -I`. Keep `microphone=()` everywhere else.
- Speaking needs no permission and no policy.
