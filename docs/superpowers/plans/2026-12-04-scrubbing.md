# Scrubbing Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Drag the sky to move through today and tomorrow, with sun, moon, clouds and snow following.

**Architecture:** The hourly values Open-Meteo already returns are kept and cached. A pure module turns them into the weather and snow depth for any moment. `main.ts` renders "the shown moment" (scrubbed, or now) instead of always now.

**Tech Stack:** strict TypeScript, Vite, Vitest, pnpm. No new dependencies.

**Spec:** `docs/superpowers/specs/2026-12-04-scrubbing-design.md`

## Global Constraints

- Drag above the horizon; right is forward; one screen width = 12 hours; 5-minute steps.
- Range: 00:00 today to the end of tomorrow, in the shown place's time zone.
- Copy: `Drag the sky to move through time`, `Back to now`, `Today`, `Tomorrow`.
- Arrows move 15 minutes, with Shift 1 hour; Escape returns. Not while typing in search.
- Return to now after 60 seconds without input, or on changing place.
- Hint: until the first drag or 8 seconds of visible page, then never again.
- Weather cache fresh for 60 minutes. Scrubbing never fetches. Budget and backoff unchanged.
- No layout shift. All text WCAG AAA. Weather never behind text (snow overhang excepted, as today). Reduced motion: nothing animates by itself.
- Run tools with `zsh -lc '...'`. Use the user's dev server on :5173 if it is up. Commit locally; **do not push** without asking.
- Commit messages end with the session's `Co-Authored-By` line.

## Review Focus

1. DST days (23 or 25 hours): range and drag stay on real time, ends at local midnight. (Task 3)
2. Hourly data with nulls, gaps or unknown codes: those hours are skipped, never `NaN` on screen. (Tasks 1, 2)
3. A tap or a vertical swipe on the sky must not enter scrub mode. (Task 3)
4. Midnight passes while scrubbed or the page is left open: the moment is clamped into the new range. (Task 3)
5. Weather arrives or refreshes while scrubbed: the scrubbed moment stays put. (Task 4, browser check)

---

### Task 1: Keep the hourly forecast

**Files:** Modify `src/weather/{conditions,cache,service}.ts`, `src/main.ts`; tests beside them.

**Interfaces — Produces:**
- `interface Hour { t: number; w: Weather }` (`t` in epoch ms)
- `interface Forecast { current: Weather; hours: Hour[] }`
- `parseForecast(raw: unknown): Forecast | null` (`null` where `fromOpenMeteo` gives `FAIR`)
- `createWeatherCache(...).put(key, f: Forecast)`, `.get(key): { forecast: Forecast; fresh: boolean } | null`
- `WeatherService.request(lat, lon, cb: (f: Forecast) => void)`

- [ ] **Step 1: Failing tests**
  - URL is exactly `…?latitude=59.3&longitude=18.1&current=temperature_2m,weather_code,cloud_cover&hourly=temperature_2m,weather_code,cloud_cover&past_days=1&forecast_days=2&temperature_unit=celsius&timeformat=unixtime&timezone=auto`
  - `parseForecast` turns `hourly.time: [3600, 7200]` into hours with `t` `3_600_000`, `7_200_000`
  - an hour with a null or unknown `weather_code` is left out; null temperature gives `tempC: null`; missing `hourly` gives `hours: []`
  - cache: fresh at 59 min, stale at 61 min
  - cache: an old entry `{k, at, w}` is returned with `hours: []` and `fresh: false`
- [ ] **Step 2:** `pnpm exec vitest run src/weather` — expect FAIL.
- [ ] **Step 3:** Implement. Storage key stays `daylight.weather.v1`. `main.ts` uses `f.current`, so behaviour is unchanged.
- [ ] **Step 4:** `pnpm exec vitest run && pnpm typecheck` — PASS.
- [ ] **Step 5:** Commit `Keep the hourly forecast`.

### Task 2: Weather and snow at any moment

**Files:** Create `src/weather/timeline.ts`, `timeline.test.ts`. Modify `conditions.ts`, `layers.ts`, `clouds.ts` and their tests.

**Interfaces — Consumes:** `Hour`, `stepSnow`.
**Produces:**
- `Weather` gains `precipAmount?: number; fogAmount?: number` (0..1, absent means 1)
- `weatherAt(hours: Hour[], t: number): Weather | null` (`null` before the first hour, after the last hour + 1 h, or in a gap over 3 h)
- `snowLevelAt(hours: Hour[], t: number): number` (runs `stepSnow` from the first hour up to `t`)

- [ ] **Step 1: Failing tests**
  - halfway between cover 0.2 and 1.0 gives 0.6; between 0° and 4° gives 2°
  - clear → snow at 25 % of the hour: `precip: 'snow'`, `precipAmount: 0.25`; snow → clear at 25 %: `0.75`
  - rain → snow: rain with amount `1 - 2f` below half, snow with `2f - 1` from half
  - fog fades the same way with `fogAmount`; `label` comes from the nearer hour
  - snow level rises through snowy hours, falls in dry ones, same `t` always gives the same level, `[]` gives 0
  - `precipParticles` alpha, `fogAlpha` and `bodyDim`'s fog part scale with the amounts
  - clouds: every cloud `id` at cover 0.5 is also present at 0.8, at the same `x` and `y`
- [ ] **Step 2:** Run — expect FAIL.
- [ ] **Step 3:** Implement. In `cloudPuffs`, take the cloud count and positions from full cover and include a cloud when `hash(id, 6) < f`, so clouds appear and vanish without the rest moving.
- [ ] **Step 4:** Full tests and typecheck — PASS.
- [ ] **Step 5:** Commit `Weather and snow depth for any moment`.

### Task 3: Scrub logic

**Files:** Create `src/scrub.ts`, `src/scrub.test.ts`.

**Interfaces — Consumes:** `civilDay(date, tz)` from `snapshot.ts`.
**Produces:**
- `scrubRange(now: number, tz: string): { min: number; max: number }` (`max` = end of tomorrow minus 5 min)
- `dragTime(start: number, dx: number, width: number, range): number`
- `stepTime(from: number, dir: -1 | 1, big: boolean, range): number`
- `isScrubDrag(dx: number, dy: number): boolean` (`|dx| >= 8` and `|dx| > |dy|`)
- `dayWord(moment: number, now: number, tz: string): 'Today' | 'Tomorrow'`
- `createScrub(deps: { onChange(): void; idleMs?: number }): { moment(): number | null; set(t: number): void; reset(): void; clamp(range): void }`

- [ ] **Step 1: Failing tests**
  - Stockholm: range starts at local 00:00; `2027-03-28` gives a first day of 23 h, `2026-10-25` of 25 h
  - `dragTime(t, width, width, range) === t + 12 h`; results are multiples of 5 min and clamped
  - `stepTime` moves 15 min, or 60 min when `big`
  - `isScrubDrag(0, 0)`, `(5, 0)`, `(10, 30)` are false; `(-12, 3)` is true
  - after `set`, `moment()` is `null` again 60 000 ms later; another `set` restarts the timer (fake timers)
  - `clamp` pulls a moment that is now before `min` up to `min`
- [ ] **Step 2:** Run — expect FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Tests and typecheck — PASS.
- [ ] **Step 5:** Commit `Scrub logic`.

### Task 4: Wire it into the page

**Files:** Modify `src/main.ts`, `index.html`, `src/style.css`, `src/pwa/mobile-css.test.ts`.

**Interfaces — Consumes:** Tasks 1–3.

- [ ] **Step 1: Failing test** in `mobile-css.test.ts`: `#sky` has `touch-action: none`; `.phase-wrap > *` alternatives share `grid-area: 1 / 1`.
- [ ] **Step 2:** Run — expect FAIL.
- [ ] **Step 3:** Markup: in `.phase-wrap`, add `#scrub-bar` (`<span id="scrub-day">` + `<button id="scrub-now">Back to now</button>`) in the same grid cell as `#phase-btn`. Toggle with `visibility`, so the box never changes size. The tooltip closes when scrubbing starts.
- [ ] **Step 4:** `main.ts`:
  - `render()` uses `scrub.moment() ?? now()` (`?at=` still sets "now"); `scrub.clamp(scrubRange(...))` first.
  - Weather: hold the `Forecast`. `shown = weatherAt(hours, moment)`, else `current` when live and `hours` is empty, else `FAIR`. `snowLevel = snowLevelAt(hours, moment)`. Delete the once-a-second snow interval.
  - The minute tick also calls `weatherService.refreshIfStale()`, so a page left open refreshes hourly.
  - Pointer events on the canvas: start only above `size.horizon * pageSize().h` and with the settings panel closed; enter on `isScrubDrag`; capture the pointer.
  - Redraw at most once per animation frame while dragging.
  - Arrow keys and Escape, ignored when focus is in an input or the panel is open.
  - `setLocation` calls `scrub.reset()`.
- [ ] **Step 5:** Tests and typecheck — PASS.
- [ ] **Step 6:** Browser check (headless Chrome over CDP): drag changes the clock; "Back to now" restores it; a tap and a vertical swipe change nothing; `.readout` rects are identical before, during and after (no layout shift); no request to Open-Meteo while dragging; a forecast delivered while scrubbed leaves the clock unchanged; one redraw takes under 16 ms. If it does not, cache the day's rise and set times per place and day.
- [ ] **Step 7:** Commit `Drag the sky to move through time`.

### Task 5: First-visit hint

**Files:** Create `src/ui/hint.ts`, `hint.test.ts`. Modify `main.ts`, `index.html`, `style.css`.

**Interfaces — Produces:** `createHint(deps: { kv: KV; visible(): boolean; onChange(shown: boolean): void; showMs?: number }): { start(): void; dismiss(): void }`, storage key `daylight.scrubHint`.

- [ ] **Step 1: Failing tests:** shows on first `start()`; hides after 8000 ms of visible time (hidden time does not count); `dismiss()` hides at once; after either, a new instance never shows; storage that throws still shows and hides without error.
- [ ] **Step 2:** Run — expect FAIL.
- [ ] **Step 3:** Implement. Add `#scrub-hint` to the same grid cell; text `Drag the sky to move through time`, or `Use ← → to move through time` when `matchMedia('(pointer: coarse)')` is false and `(pointer: fine)` is true. It must fit one line at 320px.
- [ ] **Step 4:** Tests and typecheck — PASS. Screenshot at 320×568 and 373×750.
- [ ] **Step 5:** Commit `First-visit hint for scrubbing`.

### Task 6: README and final check

- [ ] **Step 1:** In `README.md`, one bullet: `- **Time travel:** drag the sky, or use the arrow keys, to see today and tomorrow.` Change the cache time in the Open-Meteo paragraph to 60 minutes. No rationale.
- [ ] **Step 2:** `pnpm test && pnpm typecheck && pnpm build` — all pass.
- [ ] **Step 3:** Commit. Show the user screenshots and ask before pushing.
