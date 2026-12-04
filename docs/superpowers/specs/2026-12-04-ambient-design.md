# Ambient mode

## Why

Evenhour left running at home, as part of the room: an old iPad on a shelf, a spare monitor. A free feature, made properly.

## Approaches

- **A. A switch in settings, remembered on the device (chosen).**
- **B. Start after idle minutes:** surprises someone who is reading, and cannot wake a sleeping screen.
- **C. A separate address:** hard to find, and an installed app has no address bar.

## Behaviour

- `Ambient mode` in the settings panel, off by default, kept across restarts.
- A tap or key shows the cog for 5 seconds; switching off is done in the panel.
- Switching on asks the browser for full screen. After a restart a browser tab stays windowed; the installed app is full screen anyway.

## What is on screen

- More sky: the horizon sits lower.
- A large clock, the date, the place and weather, and one line: the next sunrise or sunset (`Sunrise 08:34`).
- On a special day the almanac line takes that line's place.
- No grid of times, moon line or first-visit hint.
- Dragging the sky still works. While scrubbed, the third line reads `Tomorrow · Back to now`.

## Left on for weeks

- Keeps the screen awake where the browser allows it, and again after returning to the tab.
- The text moves by up to 8px every 5 minutes against burn-in.
- Night: sky, water and text dim gradually as the sun goes below the horizon, fullest from 6° under. Text stays at least 7:1.
- New version: checked every 6 hours; the page reloads itself when nobody has touched it for 10 minutes and it is online.
- Weather keeps its hourly refresh and request budget.

## Constraints

- Ordinary mode is unchanged.
- No layout shift, apart from the deliberate burn-in movement.
- Reduced motion is honoured. No new dependencies or services.

## Not included

Backlight control, a Mac screensaver, schedules, saved places, a `?ambient` address.

## Left to the builder

Sizes of the large clock and lines across screens, and how a new version is detected.
