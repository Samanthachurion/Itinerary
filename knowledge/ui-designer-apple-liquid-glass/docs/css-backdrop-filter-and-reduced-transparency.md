# CSS for glass: backdrop-filter and prefers-reduced-transparency

- Source: https://developer.mozilla.org/en-US/docs/Web/CSS/backdrop-filter
- Source: https://developer.mozilla.org/en-US/docs/Web/CSS/@media/prefers-reduced-transparency
- Retrieved: 2026-11-29. Check the source if anything here looks out of date.

## backdrop-filter
- Applies filter functions (`blur()`, `saturate()`, `brightness()`, `contrast()`, …) to what is *behind* the
  element: "to see the effect the element or its background needs to be transparent or partially transparent."
- Example: `.box { background-color: rgb(255 255 255 / 30%); backdrop-filter: blur(10px); }`
- Baseline 2024: Chrome 76+, Edge 79+, Firefox 103+, Safari 18+ (and iOS Safari). Older Safari needed
  `-webkit-backdrop-filter`; keep it only for older devices.
- Provide a solid fallback with `@supports not (backdrop-filter: blur(1px)) { … }`.

## prefers-reduced-transparency (https://developer.mozilla.org/en-US/docs/Web/CSS/@media/prefers-reduced-transparency)
- Values `no-preference` and `reduce` (user asked for less transparency).
- **Experimental, not Baseline:** supported in Chrome/Edge 118+, Opera, Samsung Internet; **not supported in Safari or Firefox.**
  On iPhone the Reduce Transparency setting isn't visible to CSS, so make default glass readable on its own;
  also honor `prefers-contrast: more`.
