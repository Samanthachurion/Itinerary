---
name: apple-human-interface-guidelines
description: "Design the Italy Itinerary app's flows, layout and wording following Apple's Human Interface Guidelines."
---
# Apple Human Interface Guidelines

- **Hierarchy:** the trip (cities and stops) and the map are the content; controls support them.
  One clear primary action per screen ("Add to itinerary").
- **Consistency:** familiar patterns: grouped lists for cities, disclosure for optional sections
  (Google Maps key, list import), standard swipe or × to remove, confirmation for destructive actions
  ("Clear all").
- **Feedback:** every action answers: "Finding address…", "Added Trevi Fountain in Roma.",
  progress "3 of 59" during import, clear errors with a way forward.
- **Empty states:** say what to do next ("No stops yet. Add your first place above.").
- **Wording:** short, plain, sentence case, no jargon ("Google Maps key", not "API credential").
  Name things the way travelers do.
- **Layout:** 8-pt spacing grid, 16px side margins on phones, comfortable line length.
- **Typography:** system font stack (`-apple-system`, `system-ui`); clear size steps for title,
  city, stop, detail.
- **Accessibility is part of design:** see the `accessibility` skill.
- Docs: https://developer.apple.com/design/human-interface-guidelines
