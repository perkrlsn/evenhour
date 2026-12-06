import { createChoiceGate } from './ui/choice.ts';
import { fullHeight, listMaxHeight, pageBackground, shouldRefit } from './ui/viewport.ts';
import { createSearchController } from './ui/search-controller.ts';
import { createTooltip } from './ui/tooltip-state.ts';
import { createHint } from './ui/hint.ts';
import { createCitySearch } from './cities/search.ts';
import type { CityResult, FetchShard } from './cities/search.ts';
import { gridFile, gridKey } from './cities/shards.ts';
import type { CityRow, NearRow } from './cities/shards.ts';
import { nearestCity, nearLabel } from './cities/nearest.ts';
import { browserTz, coordsPlace, locate, parseCoords, validTz } from './place.ts';
import type { Place } from './place.ts';
import { formatClock, utcOffset } from './clock.ts';
import { moonInfo } from './moon.ts';
import type { MoonInfo } from './moon.ts';
import { mix } from './color.ts';
import { drawMoonIcon, drawScene, horizonFraction, makeBase, palette, pixelScale, textFraction } from './scene.ts';
import { readySea } from './palette.ts';
import type { Corner } from './scene.ts';
import { buildSnapshot, civilDay } from './snapshot.ts';
import type { Snapshot } from './snapshot.ts';
import { themeFor } from './theme.ts';
import { registerServiceWorker } from './pwa/register.ts';
import { createInstallPrompt, showIosHint } from './pwa/install.ts';
import { FAIR, summary } from './weather/conditions.ts';
import type { Forecast, Weather } from './weather/conditions.ts';
import { forecastNote, snowLevelAt, weatherAt } from './weather/timeline.ts';
import { MAX_PLACES, addPlace, findPlace, loadPlaces, placeLine, removePlace, savePlaces, selectPlace, setHere, stepPlace } from './places.ts';
import type { NamedPlace, Places } from './places.ts';
import { isPlaceSwipe } from './ui/swipe.ts';
import { shouldCycle } from './ambient/cycle.ts';
import { almanac } from './almanac.ts';
import { NIGHT_MAX, ambientHorizon, ambientSizes, burnInOffset, nextSunLine, nightLevel, nightText } from './ambient/view.ts';
import { createReveal, createWakeLock, isNewVersion, mayReload } from './ambient/stay.ts';
import type { AlmanacEvent } from './almanac.ts';
import { createScrub, dayWord, dragTime, isScrubDrag, scrubRange, stepTime } from './scrub.ts';
import { loadPrefs, savePrefs } from './weather/prefs.ts';
import { createWeatherService } from './weather/service.ts';

const $ = <T extends HTMLElement>(id: string): T => document.getElementById(id) as T;
const canvas = $<HTMLCanvasElement>('sky'), ctx = canvas.getContext('2d')!;
const cog = $<HTMLButtonElement>('cog'), panel = $('panel'), input = $<HTMLInputElement>('q'), list = $('list');
const statusEl = $('status'), useLocation = $('use-location');
const phaseWrap = document.querySelector<HTMLElement>('.phase-wrap')!, phaseBtn = $('phase-btn'), tip = $('moon-tip');
const iconCtx = $<HTMLCanvasElement>('moon-icon').getContext('2d')!;
const HINT = 'Add a city, or type lat, lon';

const DEFAULT: Place = { lat: 51.51, lon: -0.13, tz: 'Europe/London', label: 'London, United Kingdom' };
let places: Places = { list: [DEFAULT], current: 0 }, loc: NamedPlace = DEFAULT, located = false, snap: Snapshot | null = null; // the places you keep, the one shown, and whether it was chosen (not the default)
let snowLevel = 0; // snow lying on the ground at the shown moment, worked out from the hourly data
let forecast: Forecast | null = null; // what we know about the shown place's weather
let shown: Weather = FAIR, haveWeather = false; // what the scene and place line show; fair weather until (and unless) real weather arrives
const size = { w: 0, h: 0, horizon: 0.58, scale: 4 };
const params = new URLSearchParams(location.search);
const fixedNow = params.get('at'); // ?at=2026-06-21T12:00:00Z previews another moment
const frozenParam = params.get('t'); // ?t=12.5 freezes the animation at that many seconds (reproducible screenshots and checks)
const frozenT = frozenParam !== null && frozenParam !== '' && Number.isFinite(Number(frozenParam)) ? Number(frozenParam) : null;

const store = {
  get(key: string): string | null { try { return localStorage.getItem(key); } catch { return null; } },
  set(key: string, value: string): void { try { localStorage.setItem(key, value); } catch { /* private mode: just don't remember */ } }
};
const kv = { getItem: (k: string): string | null => store.get(k), setItem: (k: string, v: string): void => store.set(k, v) };
{ const saved = loadPlaces(kv); if (saved) { places = saved; loc = saved.list[saved.current]!; located = true; } }
let ambient = store.get('daylight.ambient') === '1'; // left on in a room: see the ambient section below
let prefs = loadPrefs(kv, navigator.language, browserTz()), leaving = false; // leaving: set while the page unloads, so a request cut off by a reload is not counted as a failure
addEventListener('pagehide', () => { leaving = true; }); addEventListener('pageshow', () => { leaving = false; });
const weatherService = createWeatherService({ fetch: (...a) => fetch(...a), kv, now: () => Date.now(), visible: () => document.visibilityState === 'visible', leaving: () => leaving, enabled: () => prefs.enabled });
function renderPlace(): void {
  const moment = scrub.moment(), note = moment !== null && forecast ? forecastNote(forecast.hours, moment, loc.tz) : null; // scrubbed beyond the forecast: say so
  const wx = note ? ` · ${note}` : prefs.enabled && haveWeather ? ` · ${summary(shown, prefs.unit)}` : '';
  $('place-text').textContent = placeLine(loc) + (located ? '' : ' · default') + wx;
}
/** The weather and snow for the shown moment. Outside what the forecast covers: fair weather, and no weather text. */
function applyWeather(): void {
  const t = shownTime(), hours = forecast?.hours ?? [];
  const w = weatherAt(hours, t) ?? (forecast && !hours.length && scrub.moment() === null ? forecast.current : null);
  shown = w ?? FAIR; haveWeather = w !== null; snowLevel = snowLevelAt(hours, t);
}
function weatherChanged(): void { applyWeather(); renderPlace(); drawNow(); }
function requestWeather(): void {
  forecast = null; weatherChanged();
  if (!prefs.enabled) { weatherService.cancel(); return; }
  weatherService.request(loc.lat, loc.lon, f => { if (!prefs.enabled) return; forecast = f; weatherChanged(); prefetchOthers(); });
}
/** Quietly keeps the other places' forecasts in the cache, so a swipe shows weather at once. The budget allows one request in ten seconds. */
let prefetchTimer: ReturnType<typeof setTimeout> | undefined;
function prefetchOthers(): void {
  clearTimeout(prefetchTimer); if (!prefs.enabled) return;
  let again = false;
  for (const [i, p] of places.list.entries()) {
    if (i === places.current) continue;
    const result = weatherService.prefetch(p.lat, p.lon);
    if (result === 'started') { again = true; break; } // one at a time: the budget allows the next in ten seconds
    if (result === 'later') again = true;
  }
  if (again) prefetchTimer = setTimeout(prefetchOthers, 11_000);
}
function now(): Date { const d = fixedNow ? new Date(fixedNow) : new Date(); return Number.isNaN(d.getTime()) ? new Date() : d; }

// ---- sky and readout ---------------------------------------------------------------------------------
const lastFit = { w: 0, h: 0 }; // the window size the canvas was last fitted to
const probe = $('vh-probe');
/** The size to draw for: the window's width, and the page's real height (the whole screen in an installed app, even if the window reports less). */
const pageSize = (): { w: number; h: number } => ({ w: window.innerWidth, h: fullHeight(probe.offsetHeight, window.innerHeight) });
function fit(): void {
  const page = pageSize(); lastFit.w = page.w; lastFit.h = page.h;
  const P = size.scale = pixelScale(page.w, page.h); // CSS px per logical pixel
  applyAmbientLayout(page.w, page.h);
  size.w = Math.ceil(page.w / P); size.h = Math.ceil(page.h / P); size.horizon = ambient ? ambientHorizon(window.innerHeight) : horizonFraction(window.innerHeight); // the horizon tiers follow the window height, like the CSS media queries
  canvas.width = size.w; canvas.height = size.h; // resizing clears the canvas
  if (snap) paint(snap);
}
// ---- motion: slow and quiet. ~12 frames a second, still for reduced-motion, paused when the tab is hidden. ----
const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
const FRAME_MS = 1000 / 12;
/** The settings icon's real box (so safe-area insets are respected), in logical pixels from the canvas's top-right. */
function cornerBox(): Corner { const r = cog.getBoundingClientRect(); return { w: Math.ceil((window.innerWidth - r.left + 8) / size.scale), h: Math.ceil((r.bottom + 8) / size.scale) }; }
let base: HTMLCanvasElement | null = null, textFrac = 0.3, rafId = 0, lastFrame = 0;
const animStart = performance.now();
const animTime = (): number => frozenT ?? (reduceMotion.matches ? 0 : (performance.now() - animStart) / 1000);
function drawNow(): void { if (snap && base) drawScene(ctx, snap, size.w, size.h, size.horizon, textFrac, shown.cover, cornerBox(), animTime(), base, shown, reduceMotion.matches, snowLevel); }
function loop(now: number): void { rafId = requestAnimationFrame(loop); if (now - lastFrame >= FRAME_MS) { lastFrame = now - ((now - lastFrame) % FRAME_MS); drawNow(); } } // keeps a steady 12 fps on 60 Hz screens
function stopLoop(): void { cancelAnimationFrame(rafId); rafId = 0; }
function startLoop(): void { stopLoop(); if (frozenT === null && !reduceMotion.matches && !document.hidden) rafId = requestAnimationFrame(loop); }
reduceMotion.addEventListener('change', () => { drawNow(); startLoop(); });

function paint(s: Snapshot): void {
  if (size.w < 1 || size.h < 1) return; // e.g. a hidden iframe: nothing to draw yet (the next resize repaints)
  const drift = ambient ? burnInOffset(Date.now()) : null;
  $('readout').style.transform = drift ? `translate(${drift.x}px, ${drift.y}px)` : '';
  // Where the readout starts on the sea: the text colours are chosen to be AAA over exactly that part of the scene.
  textFrac = textFraction($('readout').getBoundingClientRect().top, size.scale, size.h, size.horizon);
  const pal = palette(s, textFrac, cornerBox().h / Math.max(1, Math.round(size.h * size.horizon))), th = themeFor(pal), root = document.documentElement.style;
  const vars: Record<string, string> = {
    '--fg': pal.text.fg, '--dim': pal.text.dim, '--line': pal.text.line, '--cog': pal.text.icon,
    '--panel-bg': th.panelBg, '--panel-solid': th.panelSolid, '--panel-fg': th.panelFg, '--panel-dim': th.panelDim, '--panel-err': th.panelErr, '--panel-border': th.panelBorder, '--panel-field': th.panelField, '--panel-hover': th.panelHover, '--panel-input-border': th.panelInputBorder
  };
  const night = ambient ? nightLevel(s.sun.altitude) : 0;
  $('night').style.opacity = String(night * NIGHT_MAX);
  if (night > 0) { const text = nightText(pal.tonal, textFrac, night); Object.assign(vars, { '--fg': text.fg, '--dim': text.dim, '--line': text.fg }); }
  for (const [k, v] of Object.entries(vars)) root.setProperty(k, v);
  root.background = pageBackground(readySea(pal.tonal, 1, textFrac)); // one solid colour, the sea at the bottom: iOS paints anything outside the page with it (a gradient would turn white or grey there)
  document.querySelector('meta[name=theme-color]')?.setAttribute('content', pal.top);
  drawMoonIcon(iconCtx, s.phase.fraction, s.moonLimb, pal.text.fg, mix(pal.text.fg, pal.bg, 0.72));
  base = makeBase(size.w, size.h, size.horizon, textFrac, pal.tonal); // the still sky and sea: rebuilt once per minute or resize, reused by every frame
  drawNow(); startLoop();
}
function setTime(id: string, text: string): void {
  const el = $(id), next = /^(\d\d:\d\d) \+1$/.exec(text); // "01:27 +1": no rise/set today, the next one is tomorrow
  if (next) { el.textContent = next[1]!; const plus = document.createElement('span'); plus.className = 'plus'; plus.textContent = '+1'; el.append(plus); el.setAttribute('aria-label', `${next[1]} tomorrow`); el.title = 'Tomorrow'; }
  else { el.textContent = text; el.removeAttribute('aria-label'); el.removeAttribute('title'); }
  el.classList.toggle('next', next !== null); el.classList.toggle('word', next === null && !/^\d\d:\d\d$/.test(text));
}

const row = (dl: HTMLElement, term: string, value: string): void => {
  const dt = document.createElement('dt'), dd = document.createElement('dd'); dt.textContent = term; dd.textContent = value; dl.append(dt, dd);
};
const inDays = (n: number): string => (n <= 0 ? 'today' : n === 1 ? 'tomorrow' : `in ${n} days`);
let eventKey = '', event: AlmanacEvent | null = null;
/** Today's special event, worked out once per day and place: a drag redraws every frame. */
function eventFor(date: Date): AlmanacEvent | null {
  const key = `${civilDay(date, loc.tz).start}|${loc.lat}|${loc.lon}|${loc.tz}`;
  if (key !== eventKey) { eventKey = key; event = almanac(date, loc.lat, loc.lon, loc.tz); }
  return event;
}
/** The tooltip explaining the phase line; built with textContent only. */
function renderTip(info: MoonInfo, special: AlmanacEvent | null): void {
  const title = document.createElement('p'), blurb = document.createElement('p'), rows = document.createElement('dl');
  title.className = 'tip-title'; title.textContent = `${info.name} · ${info.waxing ? 'waxing' : 'waning'}`;
  blurb.className = 'tip-blurb'; blurb.textContent = info.blurb; rows.className = 'tip-rows';
  row(rows, 'Lit', `${info.litPercent}% of the moon's face`);
  row(rows, 'Age', `${info.ageDays} days since new moon`);
  row(rows, 'Next full moon', `${info.next.full.date} · ${inDays(info.next.full.inDays)}`);
  row(rows, 'Next new moon', `${info.next.new.date} · ${inDays(info.next.new.inDays)}`);
  const about: HTMLElement[] = [];
  if (special) {
    const head = document.createElement('p'), text = document.createElement('p');
    head.className = 'tip-title'; head.textContent = special.line; text.className = 'tip-blurb'; text.textContent = special.text;
    about.push(head, text);
  }
  tip.replaceChildren(...about, title, blurb, rows);
}

const shownTime = (): number => scrub.moment() ?? now().getTime();
const range = (): { min: number; max: number } => scrubRange(now().getTime(), loc.tz);
function render(): void {
  scrub.clamp(range()); // midnight may have passed
  const date = new Date(shownTime()), s = snap = buildSnapshot(date, loc.lat, loc.lon, loc.tz), clock = formatClock(date, loc.tz), info = moonInfo(date, loc.tz);
  applyWeather(); renderPlace();
  const moment = scrub.moment();
  const focused = document.activeElement; // read before the switch hides one of the two buttons
  phaseWrap.toggleAttribute('data-scrubbed', moment !== null);
  if (moment !== null && focused === phaseBtn) $('scrub-now').focus({ preventScroll: true }); // keyboard focus follows to the button that took its place
  else if (moment === null && focused === $('scrub-now')) phaseBtn.focus({ preventScroll: true });
  if (moment !== null) $('scrub-day').textContent = dayWord(moment, now().getTime(), loc.tz);
  $('clock').textContent = clock.time; $('date').textContent = `${clock.date} · ${utcOffset(date, loc.tz)}`;
  setTime('t-sunrise', s.times.sunrise); setTime('t-sunset', s.times.sunset);
  setTime('t-moonrise', s.times.moonrise); setTime('t-moonset', s.times.moonset);
  const special = eventFor(date);
  $('phase-text').textContent = special?.line ?? `${info.name} · ${info.litPercent}% lit`;
  phaseWrap.toggleAttribute('data-event', special !== null);
  if (ambient) $('ambient-line').textContent = special?.line ?? nextSunLine(date, loc.lat, loc.lon, loc.tz);
  renderTip(info, special); paint(s);
}
/** Makes `next` the list of places: remembered, and shown in the dots and the settings. */
function adopt(next: Places): void { places = next; loc = places.list[places.current]!; savePlaces(kv, places); renderDots(); renderPlacesPanel(); }
/** Your first place: it replaces the London placeholder. */
function startWith(first: NamedPlace): void { drag = null; scrub.reset(); located = true; adopt({ list: [first], current: 0 }); render(); requestWeather(); }
let lastSwitch = Date.now(), lastTouch = 0; // for cycling through the places in ambient mode
function goToPlace(next: Places): void { if (next === places) return; drag = null; scrub.reset(); lastSwitch = Date.now(); adopt(next); render(); requestWeather(); }
/** A city you picked is added to your places and shown; one you already have is just shown. Places stay until you remove them. */
function addPicked(place: Place, name: string): void {
  const same = findPlace(places, place);
  goToPlace(same >= 0 ? selectPlace(places, same) : addPlace(places, { ...place, ...(name.trim() ? { name } : {}) }));
}
/** "Use my location": the place found that way is updated (not added again); the first one replaces the placeholder. False when there is no room. */
function useHere(pos: { lat: number; lon: number }, beforeChange: () => void = () => undefined): boolean {
  const here: NamedPlace = { ...pos, tz: browserTz(), label: 'Your location', here: true };
  if (!located) { beforeChange(); startWith(here); return true; }
  const next = setHere(places, here);
  if (next === places) return false;
  beforeChange(); goToPlace(next); return true;
}
function removeAt(index: number): void {
  const wasCurrent = index === places.current, next = removePlace(places, index); if (next === places) return;
  adopt(next); if (wasCurrent) { drag = null; scrub.reset(); render(); requestWeather(); }
}
function renderDots(): void {
  const dots = $('dots'), had = dots.contains(document.activeElement) ? Array.from(dots.children).indexOf(document.activeElement as Element) : -1; // keyboard focus must survive the rebuild
  dots.hidden = places.list.length < 2;
  dots.replaceChildren(...places.list.map((p, i) => {
    const b = document.createElement('button'); b.type = 'button'; b.className = 'dot'; b.setAttribute('aria-label', placeLine(p));
    if (i === places.current) b.setAttribute('aria-current', 'true');
    b.addEventListener('click', () => goToPlace(selectPlace(places, i)));
    return b;
  }));
  if (had >= 0) (dots.children[Math.min(had, dots.children.length - 1)] as HTMLElement | undefined)?.focus({ preventScroll: true });
}
/** The list in the settings. Only while the panel is open (or about to open): a list that grows while the panel fades out would make its buttons jump. */
function renderPlacesPanel(aboutToOpen = false): void {
  if (!aboutToOpen && !isOpen()) return;
  const rows = $('places-list'), focused = document.activeElement, row = focused?.closest('#places-list li') ?? null, had = row ? Array.from(rows.children).indexOf(row) : -1;
  const hadRemove = focused instanceof Element && focused.classList.contains('place-remove');
  $('places').hidden = !located;
  rows.replaceChildren(...places.list.map((p, i) => {
    const li = document.createElement('li'), pick = document.createElement('button'), remove = document.createElement('button');
    pick.type = remove.type = 'button'; pick.className = 'place-pick'; pick.textContent = placeLine(p); if (i === places.current) pick.setAttribute('aria-current', 'true');
    pick.addEventListener('click', () => { goToPlace(selectPlace(places, i)); closePanel(true); });
    remove.className = 'place-remove'; remove.textContent = '×'; remove.setAttribute('aria-label', `Remove ${placeLine(p)}`); remove.disabled = places.list.length < 2;
    remove.addEventListener('click', () => removeAt(i));
    li.append(pick, remove); return li;
  }));
  if (had >= 0) { // keep keyboard focus on the same row, on its × if that is where it was and it still works
    const li = rows.children[Math.min(had, rows.children.length - 1)] as HTMLElement | undefined, remove = li?.querySelector<HTMLButtonElement>('.place-remove');
    (hadRemove && remove && !remove.disabled ? remove : li?.querySelector<HTMLElement>('.place-pick'))?.focus({ preventScroll: true });
  }
}
const FULL = 'Six places is the most. Remove one first.'; // MAX_PLACES
/** A city picked while you already have a place: the same search field asks for an optional name, then adds it. Nothing appears or moves. */
let naming: Place | null = null;
function setNaming(place: Place | null): void {
  naming = place; input.value = ''; renderList([]);
  if (place) { input.maxLength = 24; input.placeholder = 'Name it, such as Mum'; setStatus(`Adding ${place.label.split(',')[0]}. Type a name, or press Enter.`); input.focus({ preventScroll: true }); }
  else { input.removeAttribute('maxlength'); input.placeholder = 'Search a city…'; setStatus(''); }
}
function finishNaming(): void {
  if (!naming) return;
  const place = naming, name = input.value; setNaming(null); closePanel(true); addPicked(place, name); // close first, then change the places
}

// A sideways swipe on the sea moves to the next or previous place. On the sky, a drag moves time instead.
let swipe: { id: number; x: number; y: number } | null = null;
document.addEventListener('pointerdown', e => {
  swipe = null;
  if (!e.isPrimary || e.button !== 0 || isOpen() || places.list.length < 2 || e.clientY < size.horizon * pageSize().h) return;
  if (e.target instanceof Element && e.target.closest('button, a, input, .tip, .panel')) return;
  swipe = { id: e.pointerId, x: e.clientX, y: e.clientY };
});
document.addEventListener('pointermove', e => {
  if (!swipe || e.pointerId !== swipe.id) return;
  const dir = isPlaceSwipe(e.clientX - swipe.x, e.clientY - swipe.y);
  if (dir !== 0) { swipe = null; goToPlace(stepPlace(places, dir)); }
  else if (Math.abs(e.clientY - swipe.y) >= 24) swipe = null; // it went vertical
});
for (const type of ['pointerup', 'pointercancel'] as const) document.addEventListener(type, () => { swipe = null; });

// ---- moving through time ------------------------------------------------------------------------------
let renderQueued = false;
const scrub = createScrub({ onChange: () => { if (renderQueued) return; renderQueued = true; requestAnimationFrame(() => { renderQueued = false; render(); }); } }); // at most one redraw a frame
const hint = createHint({ kv, visible: () => !document.hidden && !isOpen() && !ambient, onChange: shown => phaseWrap.toggleAttribute('data-hint', shown) });
if (!matchMedia('(pointer: coarse)').matches && matchMedia('(pointer: fine)').matches) $('scrub-hint').textContent = 'Use ← → to move through time';
let drag: { id: number; x: number; y: number; from: number; active: boolean } | null = null;
canvas.addEventListener('pointerdown', e => {
  if (!e.isPrimary || e.button !== 0 || isOpen() || e.clientY >= size.horizon * pageSize().h) return; // the sky only; a tap that closes the panel does nothing else
  drag = { id: e.pointerId, x: e.clientX, y: e.clientY, from: shownTime(), active: false };
});
canvas.addEventListener('pointermove', e => {
  if (!drag || e.pointerId !== drag.id) return;
  const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
  if (!drag.active) {
    if (!isScrubDrag(dx, dy)) { if (Math.abs(dy) >= 8) drag = null; return; } // a vertical swipe stays one
    drag.active = true; canvas.setPointerCapture(e.pointerId); tooltip.closeAll(); hint.dismiss();
  }
  scrub.set(dragTime(drag.from, dx, window.innerWidth, range()));
});
for (const type of ['pointerup', 'pointercancel'] as const) canvas.addEventListener(type, () => { drag = null; });
function backToNow(): void { if (scrub.moment() !== null) { scrub.reset(); render(); } }
$('scrub-now').addEventListener('click', backToNow);
document.addEventListener('keydown', e => { // registered before the panel's Escape handler, so Escape there only closes the panel
  if (isOpen() || e.metaKey || e.ctrlKey || e.altKey || e.target instanceof HTMLInputElement) return;
  if (e.key === 'Escape') { backToNow(); return; }
  const vertical = e.key === 'ArrowUp' || e.key === 'ArrowDown';
  if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight' && !vertical) return;
  e.preventDefault(); tooltip.closeAll(); hint.dismiss();
  const forward = e.key === 'ArrowRight' || e.key === 'ArrowUp';
  scrub.set(stepTime(shownTime(), forward ? 1 : -1, vertical ? (e.shiftKey ? 'week' : 'day') : (e.shiftKey ? 'hour' : 'quarter'), range()));
});

// ---- settings panel ----------------------------------------------------------------------------------
const isOpen = (): boolean => panel.hasAttribute('data-open');
function openPanel(focusInput = true): void {
  renderPlacesPanel(true);
  panel.setAttribute('data-open', ''); panel.removeAttribute('inert'); cog.setAttribute('aria-expanded', 'true');
  if (focusInput) { void panel.offsetWidth; input.focus({ preventScroll: true }); } // flush styles first: a still-hidden panel cannot take focus
}
function closePanel(returnFocus: boolean): void {
  panel.removeAttribute('data-open'); panel.setAttribute('inert', ''); cog.setAttribute('aria-expanded', 'false');
  searchCtl.cancel(); renderList([]); if (naming) setNaming(null); else setStatus(''); if (returnFocus) cog.focus({ preventScroll: true });
}
cog.addEventListener('click', () => (isOpen() ? closePanel(true) : openPanel()));
document.addEventListener('pointerdown', e => { if (isOpen() && !panel.contains(e.target as Node) && !cog.contains(e.target as Node)) closePanel(false); });
document.addEventListener('keydown', e => {
  if (e.key !== 'Escape' || !isOpen()) return;
  if (naming) setNaming(null); // back out of naming first
  else if (!list.hidden) { searchCtl.cancel(); renderList([]); } else closePanel(true);
});

// ---- city search with autocomplete (static shard files; no server) -----------------------------------
const fetchShard: FetchShard = async file => {
  const res = await fetch(new URL(file, document.baseURI));
  if (res.status === 404) return []; // no city has a word starting with these two letters
  if (!res.ok) throw new Error(`shard ${file}: ${res.status}`);
  return (await res.json()) as CityRow[];
};
const cities = createCitySearch({ fetchShard });

/** After a geolocation fix: name the place "Near <city>" from one small static grid file. The coordinates themselves never change. */
async function nameNearestCity(lat: number, lon: number): Promise<void> {
  try {
    const res = await fetch(new URL(gridFile(gridKey(lat, lon)), document.baseURI));
    if (!res.ok) return; // 404: no cities in that cell
    const label = nearLabel(nearestCity((await res.json()) as NearRow[], lat, lon));
    const at = places.list.findIndex(p => p.here === true && p.label === 'Your location' && p.lat === lat && p.lon === lon); // it may not be the place shown any more
    if (label === 'Your location' || at < 0) return;
    adopt({ ...places, list: places.list.map((p, i) => (i === at ? { ...p, label } : p)) }); renderPlace();
  } catch { /* keep "Your location" */ }
}

interface Option { label: string; pick: () => Promise<Place> }
let options: Option[] = [], active = -1;
const gate = createChoiceGate(); // user choices beat slower automatic ones (geolocation); the latest choice wins

function setStatus(message: string, isError = false): void { statusEl.textContent = message || HINT; statusEl.classList.toggle('error', isError); }
function renderList(items: Option[]): void {
  options = items; active = -1; list.textContent = '';
  items.forEach((it, i) => {
    const li = document.createElement('li');
    li.id = 'opt' + i; li.setAttribute('role', 'option'); li.setAttribute('aria-selected', 'false'); li.textContent = it.label;
    li.addEventListener('mousedown', e => e.preventDefault()); // keep focus in the input
    li.addEventListener('click', () => void pick(i));    // click (not pointerdown) so scrolling the list on touch does not pick
    list.appendChild(li);
  });
  list.hidden = items.length === 0; if (items.length) fitList();
  input.setAttribute('aria-expanded', String(items.length > 0)); input.removeAttribute('aria-activedescendant');
}
function setActive(i: number): void {
  if (!options.length) return;
  active = (i + options.length) % options.length;
  Array.from(list.children).forEach((li, k) => li.setAttribute('aria-selected', String(k === active)));
  input.setAttribute('aria-activedescendant', 'opt' + active);
  list.children[active]!.scrollIntoView({ block: 'nearest' });
}
const cityOption = (c: CityResult): Option => ({ label: c.label, pick: async () => ({ lat: c.lat, lon: c.lon, tz: c.tz, label: c.label }) });

const searchCtl = createSearchController<CityResult>({
  search: (text, signal) => cities.search(text, 8, signal),
  onResults: items => renderList(items.map(cityOption)),
  onNone: text => { renderList([]); setStatus(`No place found for “${text}”.`); },
  onError: () => { renderList([]); setStatus('Search is unavailable right now.', true); }
});
input.addEventListener('input', () => {
  if (naming) return; // typing a name, not searching
  const text = input.value.trim();
  searchCtl.cancel(); renderList([]); setStatus(''); // stale suggestions never stay pickable while typing
  if (!text) return;
  const c = parseCoords(text);
  if (c) {
    if (!c.ok) { setStatus(c.error, true); return; }
    return renderList([{ label: `Use ${c.lat.toFixed(2)}°, ${c.lon.toFixed(2)}°`, pick: () => coordsPlace(c.lat, c.lon) }]);
  }
  if (Array.from(text).length < 2) { setStatus('Type at least two letters.'); return; }
  searchCtl.input(text);
});
input.addEventListener('keydown', e => {
  if (e.key === 'ArrowDown') { e.preventDefault(); setActive(active + 1); }
  else if (e.key === 'ArrowUp') { e.preventDefault(); setActive(active < 0 ? options.length - 1 : active - 1); }
  else if (e.key === 'Enter' && naming) { e.preventDefault(); finishNaming(); }
  else if (e.key === 'Enter') { e.preventDefault(); if (options.length) void pick(active < 0 ? 0 : active); }
});
async function pick(i: number): Promise<void> {
  const it = options[i]; if (!it) return;
  const token = gate.begin();
  searchCtl.cancel(); setStatus('Working out the time zone…');
  const place = await it.pick();
  if (!gate.isCurrent(token)) return; // a newer choice happened while this one was resolving
  input.value = ''; setStatus(''); const chosen = { ...place, tz: validTz(place.tz) };
  if (!located) { startWith(chosen); closePanel(true); return; } // the first place is yours: no questions
  if (findPlace(places, chosen) >= 0) { addPicked(chosen, ''); closePanel(true); return; } // already there: just show it
  if (places.list.length >= MAX_PLACES) { setStatus(FULL, true); return; }
  setNaming(chosen);
}
useLocation.addEventListener('click', () => {
  const token = gate.begin();
  setStatus('Locating…');
  locate(navigator.geolocation).then(
    pos => { if (!gate.isCurrent(token)) return; if (!useHere(pos, () => { setStatus(''); closePanel(true); })) { setStatus(FULL, true); return; } void nameNearestCity(pos.lat, pos.lon); },
    () => { if (gate.isCurrent(token)) setStatus('Couldn’t get your location. Search for a city instead.', true); }
  );
});

// ---- weather settings ---------------------------------------------------------------------------------
const wxOn = $<HTMLInputElement>('wx-on'), unitRadios = Array.from(document.querySelectorAll<HTMLInputElement>('input[name=unit]'));
wxOn.checked = prefs.enabled; for (const r of unitRadios) r.checked = r.value === prefs.unit;
wxOn.addEventListener('change', () => { prefs = { ...prefs, enabled: wxOn.checked }; savePrefs(kv, prefs); requestWeather(); });
for (const r of unitRadios) r.addEventListener('change', () => { if (r.checked) { prefs = { ...prefs, unit: r.value === 'F' ? 'F' : 'C', unitChosen: true }; savePrefs(kv, prefs); renderPlace(); } });

// ---- ambient mode: left on in a room -------------------------------------------------------------------
const html = document.documentElement, ambientBox = $<HTMLInputElement>('ambient-on');
const wake = createWakeLock({ request: 'wakeLock' in navigator ? () => navigator.wakeLock.request('screen') : undefined, visible: () => !document.hidden });
const reveal = createReveal({ onChange: shown => html.toggleAttribute('data-reveal', shown) });
const CHECK_MS = 6 * 3_600_000;
let lastInput = Date.now(), lastCheck = Date.now(), newer = false;

function applyAmbientLayout(width: number, height: number): void {
  html.toggleAttribute('data-ambient', ambient); html.setAttribute('data-sized', ''); // until now an ambient page keeps its readout hidden
  if (!ambient) { for (const name of ['--hf', '--a-clock', '--a-line', '--a-gap']) html.style.removeProperty(name); return; }
  const s = ambientSizes(width, height);
  html.style.setProperty('--hf', String(ambientHorizon(window.innerHeight)));
  html.style.setProperty('--a-clock', `${s.clock}px`); html.style.setProperty('--a-line', `${s.line}px`); html.style.setProperty('--a-gap', `${s.gap}px`);
}
function setAmbient(on: boolean): void {
  ambient = on; store.set('daylight.ambient', on ? '1' : '0'); wake.set(on); tooltip.closeAll();
  if (on) { reveal.poke(); void html.requestFullscreen?.().catch(() => undefined); } // a refusal leaves it windowed
  else { reveal.clear(); if (document.fullscreenElement) void document.exitFullscreen().catch(() => undefined); }
  fit(); render();
}
ambientBox.checked = ambient;
ambientBox.addEventListener('change', () => setAmbient(ambientBox.checked));
for (const type of ['pointerdown', 'keydown'] as const) document.addEventListener(type, () => { lastInput = lastTouch = Date.now(); if (ambient) { reveal.poke(); wake.refresh(); } }, true);

/** A page that is never reloaded would run an old version for ever: look now and then, and reload when nobody is there. */
async function checkForUpdate(): Promise<void> {
  if (!import.meta.env.PROD || !ambient) return;
  if (!newer && Date.now() - lastCheck >= CHECK_MS) {
    lastCheck = Date.now();
    try {
      const res = await fetch(new URL('./index.html', document.baseURI), { cache: 'no-store' });
      if (res.ok) newer = isNewVersion(await res.text(), res.url, Array.from(document.scripts, s => s.src));
    } catch { /* offline: next time */ }
  }
  if (mayReload({ newer, idleMs: Date.now() - lastInput, online: navigator.onLine, busy: isOpen() || scrub.moment() !== null, windowFullscreen: document.fullscreenElement !== null })) location.reload();
}

/** With two or more places, ambient mode shows each in turn: a minute each, paused five minutes after a touch. */
setInterval(() => {
  if (shouldCycle({ ambient, count: places.list.length, sinceSwitchMs: Date.now() - lastSwitch, sinceTouchMs: Date.now() - lastTouch, hidden: document.hidden })) goToPlace(stepPlace(places, 1));
}, 5000);

// ---- install hints ------------------------------------------------------------------------------------
const installPrompt = createInstallPrompt(), installBtn = $<HTMLButtonElement>('install'), iosHint = $('ios-hint');
iosHint.hidden = !showIosHint({ userAgent: navigator.userAgent, platform: navigator.platform, maxTouchPoints: navigator.maxTouchPoints, standalone: (navigator as Navigator & { standalone?: boolean }).standalone });
window.addEventListener('beforeinstallprompt', e => { installPrompt.capture(e); installBtn.hidden = false; });
window.addEventListener('appinstalled', () => { installPrompt.installed(); installBtn.hidden = true; });
installBtn.addEventListener('click', () => { void installPrompt.prompt().then(() => { installBtn.hidden = !installPrompt.available(); }); });

// ---- start -------------------------------------------------------------------------------------------
const tooltip = createTooltip({ onChange: open => { phaseWrap.toggleAttribute('data-open', open); phaseBtn.setAttribute('aria-expanded', String(open)); } });
phaseWrap.addEventListener('pointerenter', e => { if (e.pointerType === 'mouse') tooltip.hoverIn(); });
phaseWrap.addEventListener('pointerleave', e => { if (e.pointerType === 'mouse') tooltip.hoverOut(); });
phaseBtn.addEventListener('focus', () => { if (phaseBtn.matches(':focus-visible')) tooltip.focusIn(); }); // keyboard focus only: a tap also focuses, and would fight the tap toggle
phaseBtn.addEventListener('blur', () => tooltip.focusOut());
phaseBtn.addEventListener('click', () => tooltip.toggle());
document.addEventListener('pointerdown', e => { if (!phaseWrap.contains(e.target as Node)) tooltip.closeAll(); });
document.addEventListener('keydown', e => { if (e.key === 'Escape') tooltip.escape(); });
// The on-screen keyboard must cover the scene, not squeeze it: while the search box has focus, a height-only resize is the keyboard, so the canvas is left alone.
window.addEventListener('resize', () => { if (shouldRefit(lastFit, pageSize(), document.activeElement === input)) requestAnimationFrame(fit); });
input.addEventListener('blur', () => { if (shouldRefit(lastFit, pageSize(), false)) requestAnimationFrame(fit); });
/** Keep the suggestion list above the keyboard: its height follows the visible part of the screen. */
function fitList(): void {
  const vv = window.visualViewport;
  list.style.setProperty('--list-max', `${listMaxHeight(vv ? { height: vv.height, offsetTop: vv.offsetTop } : { height: window.innerHeight, offsetTop: 0 }, list.getBoundingClientRect().top)}px`);
}
window.visualViewport?.addEventListener('resize', fitList); window.visualViewport?.addEventListener('scroll', fitList);
(function tick(): void { setTimeout(() => { render(); weatherService.refreshIfStale(); prefetchOthers(); wake.refresh(); void checkForUpdate(); tick(); }, 60_000 - (Date.now() % 60_000) + 25); })(); // on the minute, so the clock is never stale
document.addEventListener('visibilitychange', () => { if (document.hidden) stopLoop(); else { render(); wake.refresh(); } }); // render() redraws and restarts the loop
wake.set(ambient); renderDots(); renderPlacesPanel(); fit(); render(); hint.start();
if (located) requestWeather();
window.addEventListener('load', () => { void registerServiceWorker({ prod: import.meta.env.PROD, nav: navigator }); }, { once: true });
document.addEventListener('visibilitychange', () => { if (!document.hidden) weatherService.refreshIfStale(); });

if (!located) { // First visit: ask the browser once. Anything the user chooses meanwhile wins over the result.
  const started = gate.snapshot();
  locate(navigator.geolocation).then(
    pos => { if (gate.isUnchanged(started)) { useHere(pos); void nameNearestCity(pos.lat, pos.lon); } },
    () => { if (gate.isUnchanged(started)) { openPanel(false); setStatus('Location unavailable. Search for your city.'); requestWeather(); } }
  );
}
