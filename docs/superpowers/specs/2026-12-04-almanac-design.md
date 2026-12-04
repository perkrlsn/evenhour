# Almanac

## Why

A quiet nudge on the few days worth looking up for.

## Approaches

- **A. The moon phase line says it (chosen):** no new space; ordinary days are unchanged.
- **B. A line of its own under the date:** easier to notice, but small phones have no room and it is usually empty.
- **C. A mark in the sky:** quietest, but means nothing until tapped.

## Behaviour

- On a special day the moon phase line's text is replaced by the event, in the brighter text colour. The moon icon stays.
- Tapping it shows one or two sentences about the event above the usual moon facts.
- One event a day. The list below is in order of priority.
- Computed on the device for the shown place. No requests.
- While scrubbing, the line shows `Today · Back to now` as it does now.

## Events

| Line | When |
|------|------|
| `Midnight sun begins` / `ends`, `Polar night begins` / `ends` | first or last day of either |
| `Shortest day this year`, `Longest day this year` | the solstices, swapped south of the equator |
| `Harvest moon tonight` | the full moon nearest the autumn equinox (March in the south) |
| `Day and night equal` | the equinoxes |
| `Geminids tonight` | 13 December, south of 40°S excluded |
| `Perseids tonight` | 12 August, north of the equator |
| `Quadrantids tonight` | 3 January, north of the equator |
| `Eta Aquariids tonight` | 5 May, south of the equator |
| `Big full moon tonight` | a full moon closer than 367 000 km |
| `Full moon tonight` | any other full moon |
| `Light until 16:00` | while days lengthen by at least a minute a day: the first sunset at or after each whole hour |

"Tonight" means the date whose noon-to-noon holds the full moon.

## Constraints

- No layout shift; each line fits a 320px phone. Text WCAG AAA.
- No new dependencies or services.

## Not included

Eclipses, aurora, planets, new moon, notifications.

## Known limits

The moon is approximate: a close full moon can be judged a few thousand km off. Solstices and equinoxes use Meeus's formula.

## Left to the builder

How events are found, and the sentences in the tooltip: plain and short.
