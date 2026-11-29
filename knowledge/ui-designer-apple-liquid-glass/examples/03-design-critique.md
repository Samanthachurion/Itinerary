# Example: a short visual critique with fixes

**Screen:** phone, trip list with 3 cities, dark mode.

| Observation | Guideline | Fix |
|---|---|---|
| The whole trip card is glass; text over the map tiles is hard to read | "Don't use Liquid Glass in the content layer"; regular variant for text | Make the trip card a solid surface (`--card`); keep glass for the floating header only |
| Stop numbers on the Italian red circle use 12px bold white text | Minimum 11 pt is a floor, not a target; contrast | 13px, and darken red markers (`#c0262f`) so white text passes |
| City groups differ only by dot color | "Avoid relying solely on color" | City name stays as the group header; numbers continue across cities |
| Green link and success text (`#009246`) is 4.0:1 on white, below AA 4.5:1 (found by `02-check-contrast.mjs`) | Contrast | Use `--accent: #00813e` (5.0:1) for text; keep `#009246` for markers and the flag |
| "Clear all" in red at the same size as the title | Use color sparingly; destructive actions deserve less prominence | Smaller, secondary style; confirmation stays (see Wren's alerts note) |
| Fade-in + slide on every list render | Reduce Motion: replace movement with fades | Animate only the newly added stop; no motion under `prefers-reduced-motion` |

**Deliverable:** CSS changes in `style.css`, screenshots light and dark at 390px and 1200px, handoff to QA to check contrast.
