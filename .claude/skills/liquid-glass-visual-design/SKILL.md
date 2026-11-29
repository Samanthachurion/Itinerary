---
name: liquid-glass-visual-design
description: "Give the Italy Itinerary app an Apple-style Liquid Glass look in CSS: materials, color, type, icons and motion, in light and dark mode."
---
# Liquid Glass visual design

## What Liquid Glass is
Apple's design language (2025): controls and navigation sit on a translucent, light-bending glass
layer that floats above the content, adapts to what's behind it, and stays out of the content's way.

## On the web (CSS)
- Glass surface: semi-transparent background (`rgb(255 255 255 / .55)` light, `rgb(30 32 36 / .5)` dark),
  `backdrop-filter: blur(20px) saturate(180%)` (Safari 18+ needs no prefix; add `-webkit-` only for older Safari), a 1px inner highlight
  border, soft shadow, large radius (16-24px).
- Use glass for floating controls (headers, the add card over the map on phones, toolbars),
  not for long lists of text.
- Fallback when `backdrop-filter` isn't supported, and for `prefers-contrast: more` and
  `prefers-reduced-transparency: reduce`: use solid surfaces. The transparency query works only in
  Chromium (not Safari), so default glass must be readable on its own.
- Apple: "Don't use Liquid Glass in the content layer." Over bright content, a 35% dark dimming layer helps.
- Text on glass must still meet contrast (4.5:1); test over bright map tiles.

## Color, type, motion
- Keep the Italian palette as accents: green `#009246`, red `#ce2b37`; city colors stay distinct
  for markers and route lines.
- Define every color as a token on `:root`, with dark-mode values.
- Motion: short (150-250ms), ease-out, used to show change (adding a stop, opening a section).
  Turn it off under `prefers-reduced-motion`.
- Icons: simple line icons matching SF Symbols' weight; no emoji as UI icons.
