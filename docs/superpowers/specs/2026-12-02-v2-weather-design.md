# Daylight V2: Weather (design)

Status: awaiting approval. Nothing built yet.

## Intent
Show the weather where the viewer is, as part of the scene itself: clouds, rain, snow, fog. One quiet text line says it in words. Calm, minimal, honest ("a guesstimate", per the original brief).

## Goals
- Scene reacts to current weather: cloud cover drives the existing haze banks (`cloudCover`, `bankLevels`, `nearBankAlpha`); rain and snow fall to the horizon; fog is a low flat wash; sun and moon dim through cloud.
- One text line in the existing place line, e.g. "Overcast · 3°". No new layout box, so zero CLS.
- Weather on by default; off switch in settings. Credit "Weather by Open-Meteo" in the panel (CC BY 4.0).
- Fails soft: any error means fair weather, never a broken page.

## Non-goals / anti-goals
- No hourly forecast or scrubber in this version (later; the request already asks for hourly data so it needs no second call).
- No alerts, no radar, no extra readout boxes.
- Never degrade text contrast: every new layer is capped in `limits.ts` and covered by the composite AAA test. Animated layers respect reduced motion and hidden tabs.
- Never spam Open-Meteo (below).

## Approaches considered
1. **Direct from browser to Open-Meteo, with strict client-side safeties.** Works day one, no infrastructure. Every visitor's IP and rounded location go to a third party; no sharing between visitors.
2. **Own proxy only (Cloudflare Worker with edge cache).** Best for Open-Meteo and privacy, but needs a Cloudflare account and blocks weather until it exists.
3. **Both, phased (chosen, user-confirmed order).** Ship 1 with the base URL in one constant; add 2 as phase 2 by changing that constant. Client cache and budget stay as a second layer.

Data source: Open-Meteo (free, open source, no key, CORS, non-commercial). Confirmed by the user.

## Request design (the "friendly to Open-Meteo" rules)
All are hard rules with tests:
- Coordinates rounded to 0.1° (about 11 km); fixed parameter order; plain GET, so URLs are identical and cacheable. Nearby users share a cell.
- Per-place cache in `localStorage`, 30 min TTL, newest 20 places. Stale-while-revalidate: paint cached data at once, refresh only if stale. Serve stale on failure.
- Global budget per browser (persisted, shared by tabs): at most 1 request per 10 s and 30 per hour. Over budget means no request.
- One in-flight request per place; cross-tab lock.
- 400 ms settle delay before fetching, so browsing the search list does not fetch per city.
- Fetch only while the tab is visible; no polling timer; on return to the tab, fetch once if stale.
- Backoff after 429 or network error: 5, 15, 60 min; honour `Retry-After`; never retry in a loop.
- Kill switch: a single `WEATHER_ENABLED` constant.
- One request fetches current conditions plus hourly data.

## Phase 2: proxy
Cloudflare Worker on the free tier using the edge cache (no database). Accepts only `?lat=&lon=`, rounds to 0.1°, fetches Open-Meteo once per cell per 30 min, serves stale if upstream is down, CORS for our site only. Visitors then never contact Open-Meteo directly (privacy gain). Needs the user to run `npx wrangler login`. This knowingly relaxes the earlier "no server" rule; the site works without it.

## Scene mapping (builder decides exact numbers within the caps)
- WMO weather code plus cloud cover % map to: `cloudCover` 0..1, precipitation kind (none/rain/snow) and intensity (light/moderate/heavy), fog flag.
- Rain: thin falling pixel streaks. Snow: slow drifting pixels with a little sway. Both fall to the horizon line and stop there. Strength follows intensity. Fog: low flat wash near the horizon.
- Snow on the ground (revised on the user's request): a persistent still ridge along the horizon (above the horizon line only) that starts at zero for every place you look at and builds up bit by bit while it snows (faster when heavier; it fills in column by column), up to 4 pixel rows. It stays when the snow stops and melts only slowly. It is a visual simulation per page view, not Open-Meteo's `snow_depth`.
- Cloud cover does not drive tall haze banks (the cover feeding them is capped at 0.3, so the sunset stays visible); overcast shows in dimmed sun/moon and more streak clouds.
- Sun and moon dim by cloud cover; AAA check must still pass with the dimmer scene.
- Reduced motion: precipitation drawn as a still, sparse pattern.

## Place line
"Overcast · 3°" appended inside the existing fixed-size place line (truncate rather than grow). Units: °C or °F. Default follows the browser locale (°F for en-US, Liberia and Myanmar; °C elsewhere), with a °C/°F switch in settings that is saved. The API is always asked for °C and converted on the client, so the cached data and request URLs are identical for everyone.

## Also in this work (separate commit)
Geolocation label: "Near <city>" using the nearest city within about 50 km, else "Your location". Real coordinates still drive astronomy and weather. Build step emits a coarse 1° grid, one small file per cell, fetched on demand; no external call.

## Testing
Unit tests for cache, budget, backoff, locking, rounding, WMO mapping, and the cell-sharing key. Extend the composite AAA test with precipitation and fog layers. Real-browser CLS check once, not repeated contrast sweeps.

## Left to the builder
Particle counts and speeds, exact dimming amounts, fog colour, copy for each condition, grid file layout.
