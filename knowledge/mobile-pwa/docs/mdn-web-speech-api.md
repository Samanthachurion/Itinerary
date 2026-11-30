# Web Speech API: speaking and dictating

- Sources:
  - https://developer.mozilla.org/en-US/docs/Web/API/Web_Speech_API/Using_the_Web_Speech_API
  - https://developer.mozilla.org/en-US/docs/Web/API/SpeechRecognition
  - https://developer.mozilla.org/en-US/docs/Web/API/SpeechSynthesis
  - https://developer.mozilla.org/en-US/docs/Web/API/SpeechSynthesisUtterance
- Retrieved: 2026-11-30 (checked by the orchestrator through a web reader; the section below is verified.
  The rest of this note was first written from memory and agrees with it unless the section says otherwise).

## Verified against MDN (2026-11-30). These win over anything below.
- **SpeechSynthesis** is Baseline "Widely available" (across browsers since September 2018): `speak()`,
  `cancel()`, `pause()`, `resume()`, `getVoices()`, and the `voiceschanged` event. "Older browser don't support the
  `voiceschanged` event, and just return a list of voices when `getVoices()` is fired. While on others, such as
  Chrome, you have to wait for the event to fire before populating the list."
- **SpeechRecognition is not Baseline.** Support table: Chrome 139 and Edge 139 full support; **Firefox 160 full
  support**; Safari 14.1 / iOS 14.5 support **with prefix** (`webkitSpeechRecognition`). So feature-detect
  `window.SpeechRecognition || window.webkitSpeechRecognition`. Don't sniff browsers.
- Properties: `lang` ("Setting this explicitly is the recommended best practice"), `continuous`,
  `interimResults`, `maxAlternatives`. Events: `result`, `nomatch`, `error`, `speechend`.
- **Privacy:** "The browser decides where speech recognition is performed. Depending on the browser, your audio
  might be sent to a server-based recognition service, in which case recognition won't work offline, or it might be
  processed on the user's device." On some browsers recognition is server-based by default; you can require
  on-device recognition with `processLocally` (check `available()` / `install()` first).
- **Permissions-Policy:** on-device recognition's `available()` / `install()` are controlled by the
  `on-device-speech-recognition` directive (default allowlist `self`). Recognition itself uses the microphone, so a
  site-wide `microphone=()` in `_headers` blocks dictation; the console pages need `microphone=(self)`.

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
  and recent iOS, depends on Siri/Dictation being on; unreliable. Firefox: supported from version 160 per MDN (older versions: no). So: feature-detect,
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
