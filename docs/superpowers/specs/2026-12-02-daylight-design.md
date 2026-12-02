# Daylight V1: Design

## Intent
A tiny, beautiful page that shows where the sun and moon are right now, and when they rise and set, for wherever the viewer is. A fun, calm, glanceable thing. All data is computed from astronomy formulas, with no external API.

## Goals
- Pixel-art scene: a sun or moon in the sky at its true position (below the horizon when down).
- Sky color shifts through night, dawn, day and dusk.
- Sunrise, sunset, moonrise and moonset in local time, plus the moon's real phase.
- Works offline, from a single static file.

## Non-goals (V1)
- Weather (V2: clouds, sun, rain and snow falling toward the horizon).
- Time scrubber (V2, which will need to reconcile with weather).
- Any API or backend.

## Anti-goals
- A cluttered UI or settings. It should feel quiet and simple.
- Blurry rendering; pixels must stay crisp.

## Approaches
1. **Single static HTML file, vanilla JS, canvas (chosen).** No build step, easy to host, a good fit for pixel art and for V2 particles.
2. Vite plus modules: tidier and testable, but a build step is overkill here.
3. React with SVG: heavy for one scene, and worse for pixel and particle drawing.

## Design (user-approved)
- **Rendering:** low-resolution canvas scaled up with `image-rendering: pixelated`. The sky is a gradient driven by sun altitude. The horizon sits low. The sun or moon follows its altitude and azimuth along an arc, and the moon is drawn with its phase.
- **Astronomy:** inline NOAA/SunCalc-style functions for sun position, sunrise and sunset, moon position, moonrise and moonset, and moon phase. Polar edge cases show "midnight sun" or "polar night".
- **Text:** one quiet line or block with the four times in local time.
- **Location:** browser geolocation first. If it is declined, show a small input for a city (about 200 bundled major cities, my call) or lat/long.
- **Updates:** recompute every minute.
- **Code layout:** clearly separated sections in the one file (astronomy, scene, location, UI) so V2 can add a weather layer cleanly.

## Left to the builder
Exact palette, pixel resolution, sun and moon sprites, the city list contents, and the font choice (a pixel font if it can be embedded without a network request).
