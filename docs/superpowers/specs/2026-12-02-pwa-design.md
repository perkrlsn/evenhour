# Evenhour as an installable app (PWA) (design)

Status: awaiting approval. Nothing built yet.

## Intent
Let people install Evenhour on a phone as a tile (iOS: Share → Add to Home Screen; Android/desktop Chrome: Install), open it full-screen like an app, and still get something useful with no network. Stay free, static, and a single codebase. A native/App Store wrapper is explicitly later.

## Goals
- Installable: manifest, icons (including a maskable one), iOS meta tags, a service worker.
- Opens instantly and works offline after the first visit: the app shell, the cities already looked up, and the last weather (already stored) are available with no network.
- Feels like an app when installed: no browser bar, the sky runs behind the status bar, safe areas respected (notch, home indicator), no white flash on launch.
- Mobile search is comfortable: larger input and tap targets, and the on-screen keyboard never resizes or shrinks the scene.

## Non-goals / anti-goals
- No push notifications, widgets, Live Activities or background sync (these need a native app).
- No App Store wrapper (Capacitor) in this phase.
- No new third-party calls; the service worker never touches Open-Meteo (the page already caches and throttles it).
- Never leave people stuck on an old version, and never cache anything that makes a deploy invisible.
- No layout shift, AAA text and the rest of the standing rules still apply.

## Approaches considered
1. **Manifest and icons only (no service worker).** Smallest. On iOS this is enough to get a tile and standalone mode; Android Chrome will not offer an install prompt without a service worker; nothing works offline.
2. **Manifest plus a small hand-written service worker (chosen).** No dependency. Runtime caching with simple rules (below). Installable everywhere, works offline, and we control the update behaviour.
3. **Manifest plus Workbox / vite-plugin-pwa.** Precaches every file by build manifest. More machinery and a dependency, and precaching the 830 city files plus 12,000 grid files is the wrong shape for this site; our own rules fit better.

## The manifest and icons
- `public/manifest.webmanifest`: `name` "Evenhour", `short_name` "Evenhour", `description` as in `index.html`, `display: standalone`, `start_url: "./"`, `scope: "./"` (so it works under `/evenhour/`), `background_color` and `theme_color` `#1b2250`, icons below.
- Icons (generated from the same pixel art by `scripts/build-logo.ts`, nearest-neighbour so they stay crisp): 192 and 512 px "any" (the arch on a transparent background), a 512 px **maskable** (the arch at about 60% on a solid `#1b2250` square, so Android's circle/squircle crop never cuts it), and the existing 180 px `apple-touch-icon.png`.
- Link the manifest from `index.html`.

## iOS and standalone behaviour
- Meta tags: `apple-mobile-web-app-capable`, `apple-mobile-web-app-title` "Evenhour", `apple-mobile-web-app-status-bar-style` `black-translucent` (the sky runs behind the clock).
- `viewport-fit=cover` is already set. Add the bottom safe area (`env(safe-area-inset-bottom)`) so the readout clears the home indicator, and make sure the readout and the cog respect the left and right insets in landscape.
- No white flash on launch: give `html` a static dark default background (`#1b2250`) in CSS, before the script paints the real sky. iOS ignores `background_color` for its launch screen, so this plus a quick first paint is what we can do; custom `apple-touch-startup-image` splash images are optional and left out.
- The existing dynamic `theme-color` keeps working on Android.

## The service worker
- A single worker served from the site root (`sw.js` built to `dist/sw.js`), registered from the page in production only (not in dev), with scope `./`.
- It reads its rules from a small tested module (`src/pwa/cache-rules.ts`: `classify(url, mode) → strategy`, plus the trimming policy), so the logic is unit-tested rather than only exercised in a browser. How the worker is built to share that module (a second Vite entry with a fixed file name is the expected way) is left to the builder.
- Rules:
  - **Page (navigations):** network first with a short timeout (about 3 s), falling back to the cached page. A new deploy is therefore picked up on the next online open.
  - **Hashed build files** (`assets/*`, fonts): cache first (their names change with every build, so they never go stale).
  - **City data** (`cities/*`, `grid/*`, and the time-zone chunk): stale-while-revalidate, capped (for example the 300 most recently used files) so storage stays small.
  - **Everything else, and every cross-origin request** (Open-Meteo): not touched; straight to the network.
- Updates: the new worker activates on its own (`skipWaiting` plus `clients.claim`), old cache versions are deleted on activate. Because the page itself is network first and the build files are hashed, there is no state in which people see an old page with new files or the reverse. If a deploy ever needs a hard reset, bumping one cache-version constant does it.
- Offline: after one online visit the page opens with no network, shows the last saved place, computes the sun and moon locally, and shows the last cached weather if it is under 30 minutes old or no weather otherwise. Searching for a city not seen before needs the network (its file is not cached); the page says so instead of failing silently.

## Install hints (no nagging)
- **iOS Safari, not yet installed** (`navigator.standalone` false): one extra line in the settings panel, "Install: tap Share, then Add to Home Screen". It lives in the panel, so there is no pop-up and no layout shift; it is hidden when already installed or on other browsers.
- **Chrome/Android/desktop:** capture `beforeinstallprompt` and show an "Install app" button in the settings panel when the browser offers it; hide it after installing.

## Mobile search and the on-screen keyboard
**Sizing on small screens** (the settings panel at narrow widths, about 520 px and below):
- The panel uses the screen width minus a 12 px margin each side (not a fixed 340 px), and stays below the cog.
- Input: 48 px tall, 18 px text. It must stay at least 16 px, because iOS zooms the whole page when you focus a smaller field.
- Tap targets 44 px: the "use my location" button, the weather checkbox and the °C/°F options (rows at least 44 px tall, with the visible control unchanged), the suggestion rows (48 px), and the cog (44 px).
- The suggestion list never extends under the keyboard (next point).

**The keyboard must cover the scene, not squeeze it.**
- The reason the scene can shrink: the canvas is sized from `window.innerHeight` on every resize, and on some browsers (Android with `resizes-content`) opening the keyboard shrinks the layout viewport and fires a resize.
- Fixes, together:
  - Add `interactive-widget=resizes-visual` to the viewport meta tag, which tells Chrome on Android to leave the layout alone and let the keyboard overlay it (iOS Safari and installed iOS apps already overlay).
  - Make the canvas ignore resizes that are only the keyboard: while an editable field has focus, a resize that changes only the height does not refit the canvas; it refits on blur or on a real orientation/width change.
  - Make the suggestion list and the panel fit the *visible* area: read `window.visualViewport` (height and offset) and cap the list's height to the space between the input and the keyboard, updating as the keyboard opens and closes.
- Verified in a real browser by emulating a keyboard (shrinking the visual viewport): the canvas size and the horizon must not change while the input is focused.

## Testing
- Unit tests: `classify()` for every rule (page, hashed asset, font, city file, grid file, tz chunk, cross-origin, POST, unknown), the trimming policy, the manifest (parses, required fields, every icon file exists and has the declared size), the install-hint logic (iOS Safari vs standalone vs other), and the keyboard rule ("height-only resize while editing does not refit").
- One real-browser pass: the service worker registers; the page loads fully offline after a first visit (network emulated offline); an update is picked up on the next online open; no layout shift; the canvas and horizon do not change when the keyboard opens (emulated). No repeated measurement runs.

## What is left to the builder
Exact icon sizes beyond those listed, cache names and trim limits, copy for the install hints and the offline message, and how the worker file is built.

## Open choices I made for you
- iOS install hint lives in the settings panel, not a pop-up.
- Screen-height changes are ignored only while an input is focused.
- Hand-written worker rather than Workbox.
