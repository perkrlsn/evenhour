// Colour maths: mixing and WCAG 2.x contrast. Used to keep every text at AAA (7:1) against what is actually behind it.

export const parse = (c: string): [number, number, number] => [parseInt(c.slice(1, 3), 16), parseInt(c.slice(3, 5), 16), parseInt(c.slice(5, 7), 16)];
const hex = (n: number): string => { const v = Math.max(0, Math.min(255, Math.round(n))); return (v < 16 ? '0' : '') + v.toString(16); };

export function mix(a: string, b: string, t: number): string {
  const x = parse(a), y = parse(b);
  return '#' + [0, 1, 2].map(i => hex(x[i]! + (y[i]! - x[i]!) * t)).join('');
}

/** WCAG relative luminance, 0 (black) to 1 (white). */
export function luminance(c: string): number {
  const [r, g, b] = parse(c).map(v => { const s = v / 255; return s <= 0.04045 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4); }) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** WCAG contrast ratio, 1 to 21. */
export function contrast(a: string, b: string): number {
  const la = luminance(a), lb = luminance(b);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}

const WHITE = '#ffffff', BLACK = '#000000';
export const AAA = 7;
/** Backgrounds are prepared to this stricter ratio so text can keep a hint of the scene's hue and still reach AAA. */
export const READY = 9;
const worst = (c: string, backgrounds: string[]): number => Math.min(...backgrounds.map(b => contrast(c, b)));

/**
 * Black or white text cannot reach 7:1 on mid-tone backgrounds (luminance roughly 0.10 to 0.30). Nudge such a
 * background lighter or darker, by the least amount, until black or white text can.
 */
export const aaaReady = (bg: string, min = AAA): string => aaaReadyFor(bg, c => [c], min);

/**
 * Like aaaReady, but for a background that is not flat: `variants(c)` lists every colour that can actually appear where
 * `c` is the base (say, with shimmer lightening it or a shadow darkening it). The result is the base nudged by the least
 * amount so that white text passes on all of them, or black text does. Pass `side` to force one: 'dark' (white text) or
 * 'light' (black text), so every row of a larger area can be pushed the same way.
 */
export function aaaReadyFor(bg: string, variants: (c: string) => string[], min = AAA, side?: 'dark' | 'light'): string {
  const passes = (c: string, text: string): boolean => variants(c).every(v => contrast(v, text) >= min);
  const find = (to: string, text: string): { c: string; t: number } | null => {
    for (let i = 1; i <= 200; i++) { const t = i / 200, c = mix(bg, to, t); if (passes(c, text)) return { c, t }; }
    return null;
  };
  if (side === 'dark') return passes(bg, WHITE) ? bg : (find(BLACK, WHITE)?.c ?? BLACK); // white text: push darker
  if (side === 'light') return passes(bg, BLACK) ? bg : (find(WHITE, BLACK)?.c ?? WHITE); // black text: push lighter
  if (passes(bg, WHITE) || passes(bg, BLACK)) return bg;
  const darker = find(BLACK, WHITE), lighter = find(WHITE, BLACK);
  if (darker && lighter) return darker.t <= lighter.t ? darker.c : lighter.c;
  return (darker ?? lighter)?.c ?? bg;
}

/**
 * A text colour in the hue of `base` that reaches `min` contrast against every background: `base` itself if it already
 * does, otherwise the smallest shift toward white or toward black that works.
 */
export function readableOn(backgrounds: string[], base: string, min = AAA): string {
  if (worst(base, backgrounds) >= min) return base;
  const search = (to: string): { c: string; t: number } | null => {
    for (let i = 1; i <= 100; i++) { const t = i / 100, c = mix(base, to, t); if (worst(c, backgrounds) >= min) return { c, t }; }
    return null;
  };
  const lighter = search(WHITE), darker = search(BLACK);
  if (lighter && darker) return lighter.t <= darker.t ? lighter.c : darker.c;
  return (lighter ?? darker)?.c ?? (worst(WHITE, backgrounds) >= worst(BLACK, backgrounds) ? WHITE : BLACK);
}

/** The dimmest colour on the same side of the backgrounds as `fg` that still reaches `min`: for secondary text that must stay AAA. */
export function lowestReadable(fg: string, backgrounds: string[], min = AAA): string {
  const avg = backgrounds.reduce((s, b) => s + luminance(b), 0) / backgrounds.length;
  const toward = luminance(fg) > avg ? BLACK : WHITE; // move toward the backgrounds
  if (worst(fg, backgrounds) < min) return fg;
  let lo = 0, hi = 1;
  for (let i = 0; i < 24; i++) { const mid = (lo + hi) / 2; if (worst(mix(fg, toward, mid), backgrounds) >= min) lo = mid; else hi = mid; }
  return mix(fg, toward, lo);
}
