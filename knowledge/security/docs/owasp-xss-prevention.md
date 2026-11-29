# Preventing cross-site scripting (XSS)

- Source: https://cheatsheetseries.owasp.org/cheatsheets/Cross_Site_Scripting_Prevention_Cheat_Sheet.html
- Retrieved: 2026-11-29. Check the source if anything here looks out of date.

- HTML context: "use HTML entity encoding": `&`→`&amp;`, `<`→`&lt;`, `>`→`&gt;`, `"`→`&quot;`, `'`→`&#x27;`
  (the app's `esc()` uses `&#39;`, which is equivalent).
- Attributes: "Always surround attribute values with double (`"`) or single (`'`) quotation marks."
- Safe sinks treat data as text: `textContent`, `insertAdjacentText`, `className`, `setAttribute(safeName, value)`,
  `value`, `document.createTextNode`. "When displaying text with JavaScript, assign it to the `textContent` property".
- Dangerous sinks: `innerHTML` (unless encoded or sanitized), `eval()`, string `setTimeout`/`setInterval`, inline event handlers.
- URLs: "use `encodeURIComponent()` to encode each untrusted query parameter value"; then HTML-attribute-encode
  the result when it goes into `href`. Never put untrusted full URLs (e.g. `javascript:`) into `href`.

**For this app:** every value inside `innerHTML` templates (`render`, suggestions, info windows, import
"not found" list) goes through `esc()`; directions links build coordinates only, never user text.
