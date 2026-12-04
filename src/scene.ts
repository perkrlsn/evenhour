// The layered pixel scene, drawn on a canvas of w x h logical pixels scaled up to the viewport (each "pixel" here is a
// chunky one on screen). Bottom to top: sky bands, stars, streak clouds, the sun or moon, cloud banks in front of it, a
// one-pixel horizon seam, then the sea with calm shimmer and a reflection that fades out before the text.
import { luminance, mix, parse } from './color.ts';
import { moonVisibility, readySea, skyAt, textPalette, tonal } from './palette.ts';
import { bankCover, bankLevels, nearBankAlpha } from './banks.ts';
import type { BankSpec } from './banks.ts';
import { SHIMMER_MAX, SNOW_MAX } from './limits.ts';
import { driftPx, periodicNoise, shimmerAlpha, twinkle, wobble } from './motion.ts';
import { reflectionAlpha } from './reflection.ts';
import type { TextPalette, Tonal } from './palette.ts';
import type { Snapshot } from './snapshot.ts';
import { FAIR } from './weather/conditions.ts';
import type { Weather } from './weather/conditions.ts';
import { cloudPuffs, deckWash, WASH_MAX } from './weather/clouds.ts';
import { bodyDim, fogAlpha, precipParticles, snowDrift } from './weather/layers.ts';

export { horizonColor, skyColor } from './palette.ts';
const RAD = Math.PI / 180;

/** CSS pixels per logical pixel: grows with the shorter viewport side so the scene stays proportionate from phone to 4K. */
export function pixelScale(cssWidth: number, cssHeight: number): number {
  return Math.max(3, Math.min(6, Math.round(Math.min(cssWidth, cssHeight) / 190)));
}

/** Where the horizon sits (fraction of the height). It rises on shorter screens to leave room for the readout.
 *  style.css mirrors this with `--horizon` and the same 520px / 820px breakpoints. */
export const horizonFraction = (cssHeight: number): number => (cssHeight <= 520 ? 0.4 : cssHeight <= 820 ? 0.5 : 0.58);

export interface Layout { horizonY: number; cx: number; halfWidth: number }
/** The sun and moon travel across a centred span (halfWidth either side of the middle). */
export function layout(w: number, h: number, horizon = 0.58): Layout {
  return { horizonY: Math.round(h * horizon), cx: Math.round(w / 2), halfWidth: Math.round(Math.min(w * 0.3, 64)) };
}

/** Sun radius in logical pixels: about 7% of the canvas width (8 to 28), and never more than a fifth of the sky's height. */
export const bodyRadius = (w: number, horizonY: number): number => Math.max(8, Math.min(28, Math.min(Math.round(w * 0.07), Math.round(horizonY * 0.1))));
/** The moon is a little smaller than the sun. */
export const moonRadius = (sunRadius: number): number => Math.round(sunRadius * 0.8);

/** Where the readout starts on the sea, as a fraction (0 at the horizon, 1 at the bottom of the canvas). */
export function textFraction(readoutTopCss: number, scale: number, h: number, horizon: number): number {
  const horizonY = Math.round(h * horizon), f = (readoutTopCss / scale - 3 - horizonY) / (h - horizonY); // 3 rows of margin above the first line
  return Number.isFinite(f) ? Math.max(0.02, Math.min(0.9, f)) : 0.3; // a zero-size viewport must not poison every colour with NaN
}

/** The settings icon's corner, in logical pixels from the top-right of the canvas (measured from the real icon, including safe-area insets). */
export interface Corner { w: number; h: number }
/** Would a star at (x, y), with its one-pixel sparkle arms, touch the icon's corner? */
export const starTouchesCorner = (x: number, y: number, canvasW: number, corner: Corner): boolean => x + 1 >= canvasW - corner.w && y - 1 <= corner.h;

/**
 * The sun and moon are about a quarter of a degree in radius, and the atmosphere lifts anything at the horizon by about half a
 * degree (refraction). Together that is the 0.833 degrees sunTimes uses: when the centre is that far below the horizon the upper
 * edge has just gone. The drawing follows the same rule, so what you see agrees with the times on the page.
 */
export const REFRACTION = 0.567 * RAD;
export const ANGULAR_RADIUS = 0.266 * RAD;
/** The apparent altitude at which a disc is clear of the horizon: low enough that it is not half-sunk long before sunset. */
const CLEAR = 3 * RAD;

export interface BodyPos { x: number; y: number; visible: boolean }
/**
 * Azimuth is from north, clockwise. The view faces `facing` (default south) in the centre. Within 90 degrees of it
 * the mapping is linear across the span; the rear half is squeezed toward the ends so nothing jumps across.
 *
 * Vertically, the discs are drawn far larger than their real angular size, so a plain altitude-to-pixels scale would show a body
 * that is many degrees below the horizon (or half-sunk long before sunset). Instead the disc slides through the horizon over the
 * last few degrees: clear of it at CLEAR, gone one angular radius below (the moment of rise or set), slow enough to watch. A true
 * to scale crossing takes about three minutes, which looks like popping in and out. Above that, altitude fills the sky.
 */
export function bodyScreenPos(altitude: number, azimuth: number, w: number, h: number, facing: number = Math.PI, horizon = 0.58, radius = 8): BodyPos {
  const L = layout(w, h, horizon);
  const dx = ((azimuth - facing) % (2 * Math.PI) + 3 * Math.PI) % (2 * Math.PI) - Math.PI; // -PI..PI
  const q = Math.PI / 2, side = dx < 0 ? -1 : 1, a = Math.abs(dx);
  const off = a <= q ? a / q * L.halfWidth * 0.85 : L.halfWidth * 0.85 + (a - q) / q * L.halfWidth * 0.1;
  const apparent = Math.max(-q, Math.min(q, altitude + REFRACTION)), span = Math.max(0, L.horizonY - 2 * radius - 4);
  const up = apparent <= CLEAR
    ? radius * (2 * (apparent + ANGULAR_RADIUS) / (CLEAR + ANGULAR_RADIUS) - 1)
    : radius + (apparent - CLEAR) * (span / (q - CLEAR));
  return { x: Math.round(L.cx + side * off), y: Math.round(L.horizonY - up), visible: up > -radius }; // shown until the whole disc has set
}

/**
 * Is the pixel at (dx, dy) (x right, y down) in a moon disc of radius r lit?
 * fraction: 0 new, 0.25 first quarter, 0.5 full, 0.75 last quarter (the shape is the same for waxing and waning).
 * limb: which way the lit edge points on screen, counterclockwise from right with y up (see moonLimbDirection).
 */
export function moonLit(dx: number, dy: number, r: number, fraction: number, limb: number): boolean {
  const f = fraction <= 0.5 ? fraction : 1 - fraction;
  const up = -dy, c = Math.cos(limb), s = Math.sin(limb);
  const along = dx * c + up * s, across = -dx * s + up * c; // rotate so the lit edge points along +x
  const chord = Math.sqrt(Math.max(0, 1 - (across / r) * (across / r)));
  return along / r > Math.cos(2 * Math.PI * f) * chord;
}

function rngFrom(seed: number): () => number { // small deterministic generator: the same scene every time
  let a = seed | 0;
  return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

function px(ctx: CanvasRenderingContext2D, x: number, y: number, color: string, alpha = 1, w = 1, h = 1): void {
  ctx.globalAlpha = alpha; ctx.fillStyle = color; ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h)); ctx.globalAlpha = 1;
}

export interface Palette { tonal: Tonal; top: string; horizon: string; bg: string; text: TextPalette }
/** What the page needs to know about the current scene: colours for the text, icons and overlays (all AAA over the sea). */
export function palette(snap: Pick<Snapshot, 'sun'>, textFrac: number, cornerFrac = 0.2): Palette {
  const t = tonal(snap.sun.altitude);
  return { tonal: t, top: t.top, horizon: t.horizon, bg: readySea(t, Math.min(1, textFrac + 0.1), textFrac), text: textPalette(t, textFrac, cornerFrac) };
}

/**
 * Cloud colours for the current sky: its own colour pulled toward grey (less so at night, when clouds keep the sky's blue), lit on
 * top and dark underneath. The contrast follows how bright the sky is: at night the clouds are quiet dark masses with a faint lit edge,
 * not bright grey blocks floating on a dark sky.
 */
function deckColors(t: Tonal): { base: string; shade: [string, string, string] } {
  const sky = mix(t.top, t.horizon, 0.4), [r, g, b] = parse(sky), avg = Math.round((r + g + b) / 3), grey = `#${avg.toString(16).padStart(2, '0').repeat(3)}`;
  const d = Math.max(0, Math.min(1, luminance(sky) / 0.25)); // 0 in the dark, 1 in full daylight
  const base = mix(mix(sky, grey, 0.3 + 0.55 * d), '#000000', 0.22 * (1 - d));
  return { base, shade: [mix(base, '#ffffff', 0.05 + 0.15 * d), base, mix(base, '#000000', 0.06 + 0.06 * d)] };
}

function drawStars(ctx: CanvasRenderingContext2D, w: number, horizonY: number, night: number, corner: Corner, time: number): void {
  const rnd = rngFrom(12345), n = Math.floor(w * horizonY / 450);
  for (let i = 0; i < n; i++) {
    const x = Math.floor(rnd() * w), y = Math.floor(rnd() * (horizonY - 6)), bright = rnd() < 0.15, phase = rnd(), period = 4 + rnd() * 5;
    if (starTouchesCorner(x, y, w, corner)) continue; // keep the settings icon's corner clear: a bright star behind it would cost contrast
    const tw = twinkle(time, phase, period);
    px(ctx, x, y, '#ffffff', night * (bright ? 1 : 0.8) * tw);
    if (bright) for (const [ox, oy] of [[-1, 0], [1, 0], [0, -1], [0, 1]] as const) px(ctx, x + ox, y + oy, '#ffffff', night * 0.45 * tw);
  }
}

function drawDisc(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, color: (dx: number, dy: number) => string, alpha: number | ((dx: number, dy: number) => number) = 1): void {
  for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) if (dx * dx + dy * dy <= r * r + r * 0.4) px(ctx, x + dx, y + dy, color(dx, dy), typeof alpha === 'number' ? alpha : alpha(dx, dy));
}

/** A cloud bank: a blocky silhouette rising from the horizon. Its height pattern repeats every canvas width. It does not move. */
function drawBank(ctx: CanvasRenderingContext2D, w: number, horizonY: number, spec: BankSpec, step: number, seed: number, color: string, alpha: number): void {
  const cols = Math.ceil(w / step);
  for (let c = 0; c < cols; c++) {
    const h = Math.round(spec.base * 0.4 + (spec.base * 0.6 + spec.amp) * periodicNoise(c, cols, seed));
    px(ctx, c * step, horizonY - h, color, alpha, step, h);
  }
}

/** Snow lying along the horizon: a lit top, a slightly shaded body, and a darker lip where it hangs over onto the sea. */
function drawSnow(ctx: CanvasRenderingContext2D, w: number, hy: number, level: number, maxDown: number, t: Tonal): void {
  const { up, down } = snowDrift(level, w, maxDown);
  const lit = mix('#ffffff', t.horizon, 0.2), body = mix('#ffffff', t.horizon, 0.36), lip = mix('#ffffff', t.horizon, 0.55);
  for (let x = 0; x < w; x++) {
    const above = up[x]!, below = down[x]!;
    if (above === 0) continue;
    px(ctx, x, hy - above, lit, SNOW_MAX);
    if (above + below > 1) px(ctx, x, hy - above + 1, body, SNOW_MAX, 1, above + below - 1);
    if (below > 0) px(ctx, x, hy + below - 1, lip, SNOW_MAX);
  }
}

/** The still part of the scene (sky bands and sea), drawn once per minute or resize and reused by every frame. */
export function makeBase(w: number, h: number, horizon: number, textFrac: number, t: Tonal): HTMLCanvasElement {
  const canvas = document.createElement('canvas'); canvas.width = w; canvas.height = h;
  const ctx = canvas.getContext('2d')!, hy = layout(w, h, horizon).horizonY;
  for (let y = 0; y < hy; y++) px(ctx, 0, y, skyAt(t, y / hy), 1, w, 1);
  for (let y = hy; y < h; y++) px(ctx, 0, y, readySea(t, (y - hy) / (h - hy), textFrac), 1, w, 1);
  return canvas;
}

/**
 * One frame at animation time `time` (seconds). `base` is the cached output of makeBase for this size and moment; without it
 * one is made. Only the moving layers are drawn here: stars twinkle, haze and streak clouds drift, shimmer glides, the
 * reflection sways. Strengths never exceed the limits the text colours were checked against.
 */
export function drawScene(ctx: CanvasRenderingContext2D, snap: Snapshot, w: number, h: number, horizon = 0.58, textFrac = 0.3, cloudCover = 0.2, corner: Corner = { w: 0, h: 0 }, time = 0, base?: CanvasImageSource, weather: Weather = FAIR, still = false, snowLevel = 0): void {
  if (w < 1 || h < 1) return;
  const L = layout(w, h, horizon), hy = L.horizonY, sunAlt = snap.sun.altitude, t = tonal(sunAlt);
  const sunR = bodyRadius(w, hy), moonR = moonRadius(sunR), scale = w / 120;
  ctx.drawImage(base ?? makeBase(w, h, horizon, textFrac, t), 0, 0);

  const night = Math.max(0, Math.min(1, (-sunAlt / RAD - 3) / 12));
  const wash = deckWash(weather.cover), deckF = wash / WASH_MAX;
  if (night > 0) drawStars(ctx, w, hy, night * (1 - 0.95 * deckF), corner, time); // a cloud deck hides the stars

  // thin streak clouds, behind the sun and moon, drifting slowly to the right
  { const rnd = rngFrom(21);
    for (let i = 0; i < Math.round((5 + cloudCover * 10) * scale); i++) {
      const len = (10 + rnd() * 24) * scale, x0 = rnd() * w, y = hy - hy * 0.18 - rnd() * hy * 0.45, speed = 0.3 + rnd() * 0.6;
      const x = ((x0 + driftPx(time, speed, w + len)) % (w + len)) - len;
      px(ctx, x, y, mix(t.nearTint, t.top, 0.35), 0.5 + cloudCover * 0.3, len, 1);
    } }

  // the far cloud bank sits BEHIND the sun and moon, so a setting sun is not hidden by a wall of cloud
  const bc = bankCover(cloudCover), banks = bankLevels(hy, bc), farStep = Math.max(3, Math.round(w / 32)), nearStep = Math.max(2, Math.round(w / 42));
  drawBank(ctx, w, hy, banks.far, farStep, 3, mix(t.farTint, t.horizon, 0.45), 0.55 + bc * 0.3);

  // cloudy or overcast: the sky goes grey here, and the deck of clouds is drawn further down, in front of the sun and moon
  const deck = deckColors(t), puffs = cloudPuffs(weather.cover, w, hy, time, still);
  if (wash > 0) px(ctx, 0, 0, deck.base, wash, w, hy);

  // the sun and moon, flat and tonal, clipped at the horizon (the low near bank in front hides the rest as they set)
  const m = bodyScreenPos(snap.moon.altitude, snap.moon.azimuth, w, h, snap.facing, horizon, moonR);
  const s = bodyScreenPos(sunAlt, snap.sun.azimuth, w, h, snap.facing, horizon, sunR);
  const moonDark = mix(t.top, '#1b1f3b', 0.3);
  ctx.save(); ctx.beginPath(); ctx.rect(0, 0, w, hy); ctx.clip();
  const bodyAlpha = 1 - bodyDim(weather); // cloud dims the sun and moon
  const vis = moonVisibility(sunAlt), lit = (dx: number, dy: number): boolean => moonLit(dx, dy, moonR, snap.phase.fraction, snap.moonLimb);
  if (m.visible) drawDisc(ctx, m.x, m.y, moonR, (dx, dy) => (lit(dx, dy) ? '#eef0ff' : moonDark), (dx, dy) => bodyAlpha * (lit(dx, dy) ? vis.lit : vis.dark)); // by day the moon is a pale ghost
  if (s.visible) drawDisc(ctx, s.x, s.y, sunR, () => t.sun, bodyAlpha);
  ctx.restore();

  for (const p of puffs) px(ctx, p.x, p.y, deck.shade[p.shade], [0.92, 0.88, 0.85][p.layer]!, p.w, p.h); // all the clouds are in front of the sun and moon, so they can cover them; thin spots let them glow through

  // the near bank in front: low, darker and see-through (the sun glows through it as it sets), and, like the far one, still (the streak clouds above, the stars and the water carry the motion)
  drawBank(ctx, w, hy, banks.near, nearStep, 11, mix(t.nearTint, t.horizon, 0.45), nearBankAlpha(bc));

  // weather, above the horizon only (the text sits on the sea): a low fog wash, rain or snow falling to the horizon
  { const fog = fogAlpha(weather), fogRows = Math.round(hy * 0.4);
    if (fog > 0) for (let i = 0; i < fogRows; i++) px(ctx, 0, hy - 1 - i, mix(t.horizon, '#ffffff', 0.4), fog * (1 - i / fogRows), w, 1);
    const flake = weather.precip === 'snow' ? '#ffffff' : mix('#ffffff', t.horizon, 0.45);
    for (const p of precipParticles(weather, w, hy, time, still)) px(ctx, p.x, p.y, flake, p.alpha, 1, p.len);
  }

  // calm shimmer (never more than SHIMMER_MAX white) gliding sideways, faster the nearer it is, and the body's swaying reflection
  { const rnd = rngFrom(5);
    for (let y = hy + 1; y < h; y += 2) {
      const f = (y - hy) / (h - hy), len = (6 + rnd() * 18) * scale, x0 = rnd() * w, phase = rnd(), period = 6 + rnd() * 6, ww0 = 0.4 + rnd() * 0.6;
      const x = ((x0 + driftPx(time, 0.35 + 1.1 * f, w + len)) % (w + len)) - len;
      px(ctx, x, y, '#ffffff', shimmerAlpha(time, phase, period, SHIMMER_MAX * (1 - f * 0.5)), len, 1);
      const reflect = (r: number, color: string, strength: number): void => {
        const alpha = reflectionAlpha(f, textFrac, strength); // fades out before the text; at most 14% behind it
        const ww = r * 1.6 * (1 - f * 0.3) * ww0 * (1 + 0.1 * Math.sin(6.2832 * (time / 7 + y * 0.05)));
        px(ctx, (s.visible ? s.x : m.x) + wobble(time, y, f) - ww / 2, y, color, alpha, ww, 1);
      };
      if (s.visible && s.y - sunR < hy) reflect(sunR, t.sun, 1); else if (m.visible && m.y - moonR < hy) reflect(moonR, '#eef0ff', 0.8);
    } }
  px(ctx, 0, hy, mix(t.horizon, t.nearTint, 0.5), 0.9, w, 1); // the seam
  drawSnow(ctx, w, hy, snowLevel, Math.floor(textFrac * (h - hy)), t); // last: it lies on the edge and hangs over it, short of the text
}

/** A tiny pixel moon showing the phase, for the readout (draw onto an 11x11 canvas). */
export function drawMoonIcon(ctx: CanvasRenderingContext2D, fraction: number, limb: number, lit: string, dark: string): void {
  const r = 5;
  ctx.clearRect(0, 0, 11, 11);
  for (let y = -r; y <= r; y++) for (let x = -r; x <= r; x++) {
    if (x * x + y * y <= r * r) px(ctx, x + r, y + r, moonLit(x, y, r, fraction, limb) ? lit : dark);
  }
}
