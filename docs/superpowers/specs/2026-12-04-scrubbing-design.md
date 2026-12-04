# Scrubbing through time

## Why

Evenhour at home, as something to play with: drag the sky and watch sun, moon, clouds and snow change. The page stays quiet.

## Approaches

- **A. Drag the sky (chosen):** nothing new on screen until touched. Harder to discover, so there is a first-visit hint.
- **B. A timeline along the horizon:** obvious, but always there.
- **C. Tap the clock for a timeline:** clean, but an extra step every time.

## Behaviour

- Drag sideways above the horizon. Right goes forward. One screen width is 12 hours, in 5-minute steps.
- Range: 00:00 today to the end of tomorrow, in the shown place's time zone.
- Everything follows the scrubbed moment: sky, sun, moon, colours, clock, date, rise and set times, moon phase, weather.
- The time stays on release. It returns to now through "Back to now", Escape, 60 seconds without input, or changing place.
- Keyboard: left and right arrows move 15 minutes (with Shift, an hour). Not while typing in search.
- While scrubbed, the moon phase line is replaced by the day and a button: `Tomorrow · Back to now`. Same box, so nothing moves. It works on small screens, where the date is hidden.

## First-visit hint

- `Drag the sky to move through time`, in the moon phase line's box.
- Shown until the first drag or for 8 seconds of visible page, then never again on that browser.
- On devices without touch it may mention the arrow keys.

## Weather

- Same single Open-Meteo request, plus `past_days=1` and Unix timestamps. Keep the hourly values we now discard.
- Cache them per place. Scrubbing never fetches.
- Cloud cover and temperature are interpolated between hours. Rain, snow and fog fade in and out.
- Snow depth is worked out from the hours since the start of yesterday, using the existing build-up and melt rates. Live and scrubbed views agree, and it no longer starts at zero on load.
- Without hourly data (weather off, offline, failed request) the sky still scrubs, with fair weather. Moments outside the data do the same.

## Constraints

- No layout shift. All text WCAG AAA at every scrubbed moment. Weather never behind text.
- Reduced motion: dragging works, nothing animates by itself.
- No new dependencies or services. The existing request budget and backoff stay.

## Not included

BFF, saved places, almanac, sharing links, a timeline control, momentum after release.

## My calls, open to change

- Refresh weather after 60 minutes instead of 30.
- The numbers above: 12 hours per screen width, 5-minute steps, 8 and 60 seconds.
- Old cached weather without hours counts as stale.

## Left to the builder

Redraw throttling while dragging, how the hours are stored, and checking that clouds change smoothly as cover changes.
