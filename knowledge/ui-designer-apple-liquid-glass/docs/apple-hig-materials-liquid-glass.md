# Materials and Liquid Glass

- Source: https://developer.apple.com/design/human-interface-guidelines/materials
- Retrieved: 2026-11-29. Check the source if anything here looks out of date.

- "Liquid Glass is a dynamic material that unifies the design language across Apple platforms, allowing you
  to present controls and navigation without obscuring underlying content."
- It "forms a distinct functional layer for controls and navigation elements — like tab bars and sidebars —
  that floats above the content layer".
- "Don't use Liquid Glass in the content layer." Use standard materials (blur, vibrancy) for content-layer
  elements such as backgrounds. Exception: transient controls (sliders, toggles) take on glass while being used.
- Variants: **regular** "blurs and adjusts the luminosity of background content to maintain legibility" (use
  for components with a lot of text); **clear** "is highly translucent" (use over photos/video/media).
- "Use Liquid Glass effects sparingly." Overuse distracts from content.
- Legibility with clear glass: "If the underlying content is bright, consider adding a dark dimming layer of 35% opacity."
- Standard materials on iOS: ultra-thin, thin, regular (default), thick.

**For this app:** the map and the trip list are content. Glass belongs on floating controls (header bar,
the add-a-stop sheet over the map on phones), using the regular variant because they hold text.
