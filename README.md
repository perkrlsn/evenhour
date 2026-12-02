<p align="center">
  <img src="docs/assets/banner.svg" alt="Evenhour" width="420">
</p>

<p align="center">
  <strong>Where the sun and the moon are right now, and when they rise and set, wherever you are.</strong><br>
  A quiet pixel sky. Static files, no server, no tracking.
</p>

<p align="center">
  <a href="https://perkrlsn.github.io/evenhour/"><strong>Open it</strong></a>
</p>

<p align="center">
  <img src="docs/assets/screenshot-sunset.png" alt="A midsummer sunset over Stockholm: the sun on the horizon, the first-quarter moon high above" width="260">
  <img src="docs/assets/screenshot-overcast.png" alt="An overcast morning over Denver: layers of low clouds, a pale sun behind them" width="260">
  <img src="docs/assets/screenshot-night.png" alt="A drizzly night: dark clouds, rain falling to the horizon" width="260">
</p>

## What it shows

- **The sky as it is right now:** the sun and the moon where they really are, with the real phase of the moon drawn the way you would see it from where you are (flipped in the southern hemisphere, lying like a bowl in the tropics). The whole page takes its colours from the time of day.
- **Sunrise, sunset, moonrise and moonset** for the day, in the place's own time zone. When the moon has no rise or set today, the next one is shown with a small `+1`; near the poles it says the sun or moon is up or down all day.
- **Weather, in the scene:** cloud, rain, snow, fog and snow on the ground, plus one short line such as `Overcast · 4°C`. Clouds pass in front of the sun and moon; snow builds up on the ground while it snows and melts slowly afterwards.
- **Any place:** search any of ~70,000 cities (accents optional), type `lat, lon`, or use your location. Geolocated places are named `Near <city>`.
- **°C or °F**: Celsius by default (Fahrenheit only if both your language region and time zone are in a °F country) until you choose.

Add `?at=2026-06-21T19:35:00Z` to the URL to look at another moment, and `&t=12` to freeze the animation at 12 seconds (handy for screenshots).

## Install it as an app

Evenhour is a progressive web app, so it can live on your home screen like any other app:

- **iPhone and iPad (Safari):** tap Share, then **Add to Home Screen**. The settings panel reminds you.
- **Android and desktop Chrome or Edge:** use **Install app** in the settings panel (or the browser's own install button).

Installed, it opens full-screen with the sky behind the status bar. It also works offline after one visit: the page, the places you have looked at and the last weather are kept on the device. A city you have never searched for needs the network.

## How it works

Everything is computed in your browser; nothing needs a server.

- **Astronomy** (`src/astro.ts`): sun and moon position, rise and set, and moon phase, from SunCalc/NOAA-style formulas. Rise and set times are found by scanning the local civil day (daylight-saving safe). The moon's tilt comes from the bright-limb angle minus the parallactic angle (`moonLimbDirection`).
- **The scene** (`src/scene.ts`): a layered pixel canvas: sky bands, stars, streak clouds, the sun and moon clipped at the horizon, a cloud deck, haze banks, a calm sea with shimmer and a swaying reflection. Motion is slow, in whole pixels at about 12 fps. It stands still with `prefers-reduced-motion` and pauses in hidden tabs.
- **City search without a server** (`src/cities/`): [GeoNames](https://www.geonames.org) cities are split at build time into ~830 small files, one per two-letter word prefix. The browser fetches only the file for what you typed. Raw coordinates get their time zone from [`@photostructure/tz-lookup`](https://github.com/photostructure/tz-lookup), loaded on demand.
- **Weather** (`src/weather/`): the one third-party call, to [Open-Meteo](https://open-meteo.com) (free, no key). See below.
- **Offline and install** (`src/pwa/`): a small hand-written service worker. The page loads from the network first (so a new deploy shows on the next online visit) and falls back to the cache; hashed build files are cached for good, city data is cached with a cap, and anything else (the weather request included) is never touched. The rules are plain functions with tests (`cache-rules.ts`).
- **The keyboard:** on a phone the on-screen keyboard covers the scene instead of squeezing it: the viewport is set to `resizes-visual`, and a height-only resize while the search box has focus does not refit the canvas. The suggestion list is sized to the visible area above the keyboard.
- **Accessibility:** all text is WCAG AAA (7:1 or better) over every moment of the day and night. The text colours are chosen from the scene's own hue and verified against the strongest thing any animated layer can put behind them. Weather layers are drawn above the horizon only, so they never sit behind text.
- **No layout shift:** the sky is a fixed canvas, every text has a fixed-size box, and the settings panel and suggestions are overlays.

### Being polite to Open-Meteo

Weather is on by default and can be switched off in the settings panel. Your location is rounded to about 11 km before it is sent. The page is built to make very few requests:

- Nearby places share one cached answer (coordinates rounded to 0.1°); answers are kept for 30 minutes for the 20 most recent places.
- At most 1 request every 10 seconds and 30 an hour per browser, shared across tabs, with a short pause before fetching so that browsing the search list does not fetch for every city you pass.
- No polling, and nothing at all while the tab is hidden.
- After a failure it backs off for 5, then 15, then 60 minutes, and honours `Retry-After`.
- If anything goes wrong the page shows fair weather and carries on.

`src/weather/config.ts` holds a kill switch (`WEATHER_ENABLED`) and the base URL, so the requests can later be pointed at a small caching proxy.

## Develop

Needs Node 22.18 or newer and [pnpm](https://pnpm.io).

```sh
pnpm install
pnpm dev          # local dev server
pnpm test         # unit tests (Vitest)
pnpm typecheck    # TypeScript, strict
pnpm build        # -> dist/ (static site)
pnpm preview      # serve dist/ locally
```

Stack: Vite, TypeScript (strict, run directly by Node for scripts), Vitest, pnpm. No framework and no runtime dependencies beyond the time-zone lookup and two fonts.

```
src/            the app (astro, scene, palette, weather/, cities/, ui/) and its tests
scripts/        build steps: city shards, the logo and icons
data/           the compact city list (GeoNames, committed)
public/         static files; cities/ and grid/ are generated at build time
docs/           design notes and plans (docs/superpowers) and the README images
```

### Regenerating things

- **City data (rarely):** download `cities5000.zip` and `admin1CodesASCII.txt` from <https://download.geonames.org/export/dump/> and run `node scripts/build-cities.ts cities5000.txt admin1CodesASCII.txt` (rewrites `data/cities.json`).
- **The logo and icons:** the arch mark is pixel art defined in code (`scripts/logo-art.ts`), and so is the square app icon (the same scene filling the whole square). `node scripts/build-logo.ts` rewrites `public/favicon.svg`, `docs/assets/{logo,banner}.svg` and the install icons `public/icon-*.png` and `apple-touch-icon.png` (PNG files written by a tiny built-in encoder, no tools needed).

## Deploy

The site is plain static files and is published to GitHub Pages by `.github/workflows/deploy.yml` on every push to `main` (install, typecheck, test, build, deploy). The build uses relative URLs, so it works at `https://<user>.github.io/<repo>/` and on a custom domain. In the repository settings, Pages must use **Source: GitHub Actions**.

## License

[MIT](LICENSE). The city and weather data keep their own licences (see below).

## Credits

- Weather data by [Open-Meteo](https://open-meteo.com), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).
- City data © [GeoNames](https://www.geonames.org), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).
- Fonts: [Silkscreen](https://fonts.google.com/specimen/Silkscreen) and [Tiny5](https://fonts.google.com/specimen/Tiny5), SIL Open Font License 1.1, self-hosted via `@fontsource`.
