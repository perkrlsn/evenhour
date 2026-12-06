# Places

## Why

See what the time and weather is like where someone you love is, one swipe away. A glance, not a list.

## Approaches

- **A. Swipe the sea, dots under the readout (chosen).** Dragging the sky still moves time.
- **B. Swipe anywhere:** fights with scrubbing.
- **C. A list or menu:** several taps for what should be a glance.

## Behaviour

- Up to six places, in a row. The first is yours.
- A sideways swipe on the sea (below the horizon) shows the next or previous place; it wraps. The whole page, sky included, becomes that place's now.
- A row of dots shows which place you are on, and is only there with two or more places. The dots are buttons, so a click or Tab and Enter works too.
- A place has an optional name. The line shows `Mum · Sapporo`, or just the city without a name.
- Switching places returns time to now.
- The weather of the other places is fetched in the background, one request at a time through the existing budget, and kept in the existing cache, so a swipe shows weather at once.
- Beyond the forecast: while scrubbed past it, the place line says `no forecast after Mon 8 Dec` instead of silently dropping the weather.

## Managing places (settings)

- Searching for a city adds it and shows it. Places stay until you remove them; nothing replaces a place.
- Your first place is added without questions. From the second on, the same search field asks for an optional name, and Enter adds it. A city you already have is just shown. At six, it asks you to remove one.
- "Use my location" keeps one place of its own and updates it, rather than adding another each time.
- Each place can be removed; the last one cannot. Renaming is done by removing and adding again.
- Stored in `daylight.places`. An existing saved place becomes the first.

## Ambient mode

With two or more places, it shows each in turn, one minute each. A touch pauses it for five minutes. With one place nothing changes.

## Constraints

- No layout shift. The dots sit inside the text area verified for contrast, and are readable against it (3:1 at least).
- All text AAA. Reduced motion: switching is instant anyway.
- Weather requests stay within the budget: at most 30 an hour, and six places refresh about once an hour each.
- No new services or dependencies.

## Not included

Links to share places, places from other devices, automatic cycling outside ambient mode, drag-to-reorder, renaming in place.

## Left to the builder

Exact dot placement and size; how adding a place is laid out in the panel.
