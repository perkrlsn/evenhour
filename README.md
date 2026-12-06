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

- **The sky right now:** the sun and moon where they are, with the moon's phase and tilt as seen from that place. The colours follow the time of day.
- **Sunrise, sunset, moonrise and moonset** for the day, in the place's own time zone. When the moon has no rise or set today, the next one is shown with a small `+1`; near the poles it says the sun or moon is up or down all day.
- **Weather:** cloud, rain, snow and fog in the scene, plus a short line such as `Overcast, 4°C`. Snow settles in drifts along the horizon and melts slowly.
- **Any place:** search any of ~70,000 cities (accents optional), type `lat, lon`, or use your location. Geolocated places are named `Near <city>`.
- **°C or °F**.
- **Almanac:** on special days the moon line says so, such as a meteor shower or the shortest day.
- **Places:** keep a few places and swipe the water to see what it is like there.
- **Ambient mode:** a quiet, full-screen view to leave on at home. Switch it on in settings.
- **Time travel:** drag the sky, or use the arrow keys, to see today and tomorrow.

Add `?at=2026-06-21T19:35:00Z` to the URL to look at another moment, and `&t=12` to freeze the animation at 12 seconds (handy for screenshots).

## Install it as an app

Evenhour is a progressive web app, so it can live on your home screen like any other app:

- **iPhone and iPad (Safari):** tap Share, then **Add to Home Screen**. The settings panel reminds you.
- **Android and desktop Chrome or Edge:** use **Install app** in the settings panel (or the browser's own install button).

It works offline after one visit. Searching for a new city needs the network.

## How it works

Everything is computed in your browser; nothing needs a server.

- **Astronomy** (`src/astro.ts`): sun and moon position, rise and set, and moon phase, from SunCalc/NOAA-style formulas.
- **The scene** (`src/scene.ts`): a layered pixel canvas. It stands still with `prefers-reduced-motion`.
- **City search** (`src/cities/`): [GeoNames](https://www.geonames.org) cities, split at build time into small files by word prefix. Time zones for raw coordinates come from [`@photostructure/tz-lookup`](https://github.com/photostructure/tz-lookup).
- **Weather** (`src/weather/`): [Open-Meteo](https://open-meteo.com), the only third-party call.
- **Offline and install** (`src/pwa/`): a small hand-written service worker.

### Open-Meteo

Weather can be switched off in the settings panel. Coordinates are rounded to 0.1° (about 11 km), answers are cached for 60 minutes, and each browser sends at most 30 requests an hour. `src/weather/config.ts` holds a kill switch and the base URL.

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
