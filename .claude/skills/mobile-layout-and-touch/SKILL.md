---
name: mobile-layout-and-touch
description: "Make the Italy Itinerary app work well on phones: small screens, touch, safe areas, keyboard and the suggestion list."
---
# Mobile layout and touch

- Breakpoint today: under 820px the layout is one column with the map on top (55vh).
- Touch targets at least 44×44 px (the × remove buttons and suggestion rows included).
- Respect safe areas on iPhone: `viewport-fit=cover` with `env(safe-area-inset-*)` padding.
- Inputs at 16px or larger so iOS doesn't zoom on focus.
- The suggestion list must stay visible above the on-screen keyboard and close on outside tap;
  selection uses `mousedown` so the tap registers before the input blurs. Keep that.
- Map gestures: don't trap page scrolling inside the map on small screens.
- Long names and addresses wrap (`overflow-wrap: anywhere`); never cause horizontal scroll at 320px wide.
- Test at 320, 375, 390 and 430px wide, portrait and landscape, light and dark.
