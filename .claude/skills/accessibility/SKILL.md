---
name: accessibility
description: "Make the Italy Itinerary app accessible to WCAG 2.2 AA: screen readers, keyboard, contrast, motion."
---
# Accessibility (WCAG 2.2 AA)

- **Screen readers:** labels on every input; status messages in `role="status"` (already on `#msg`
  and `#importMsg`); the suggestion list as `role="combobox"` + `role="listbox"` with `aria-expanded`
  (already there). Remove buttons need `aria-label` with the stop name.
- **Keyboard:** everything reachable with Tab; arrows/Enter/Escape in suggestions (already there);
  visible focus outline; no focus traps.
- **Map:** the map is a visual extra. Everything on it (stops, order, distances) must also be in
  the list, which it is. Keep it that way.
- **Contrast:** 4.5:1 for text, 3:1 for icons and focus rings; check on glass surfaces and in dark mode.
  City colors need a second cue besides color (the city name and stop number).
- **Motion and transparency:** honor `prefers-reduced-motion` and `prefers-reduced-transparency`.
- **Touch:** targets at least 24×24 CSS px (WCAG 2.2 minimum), 44×44 recommended.
- **Test:** VoiceOver on iPhone and Mac, keyboard-only run, zoom to 200%, axe or Lighthouse audit.
