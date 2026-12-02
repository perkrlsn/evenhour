// The Evenhour mark, drawn in code as a grid of pixels so it stays crisp at any size and can be regenerated (see build-logo.ts).
// It is an arch (a dawn window): rounded top, flat base, so it is neither a square nor a circle. Inside: a half sun on the horizon,
// a crescent moon and two stars above it, and the sun's reflection in the water, which is what the app itself shows.
export type Px = string | null;
export type Grid = Px[][];
export const W = 24, H = 28, HORIZON = 18, OUTLINE = '#0b0f26', SUN = '#ffd97a', MOON = '#eef0ff';

const SKY: [from: number, colour: string][] = [[0, '#1b2250'], [5, '#2c2f6b'], [9, '#5a3f8f'], [13, '#b0568a'], [16, '#f08a6a']];
const SEA: [from: number, colour: string][] = [[19, '#3b2f78'], [22, '#2a2a68'], [25, '#1d2255']];

const inArch = (x: number, y: number): boolean => y >= 12 || (x + 0.5 - 12) ** 2 + (y + 0.5 - 12) ** 2 <= 144;
const bandAt = (bands: [number, string][], y: number): [number, string] => bands.filter(([from]) => from <= y).pop()!;

export function markPixels(): Grid {
  const g: Grid = Array.from({ length: H }, (_, y) => Array.from({ length: W }, (_, x) => (inArch(x, y) ? '#000000' : null)));
  const inside = (x: number, y: number): boolean => x >= 0 && y >= 0 && x < W && y < H && inArch(x, y);
  const interior: boolean[][] = g.map((row, y) => row.map((_, x) => inside(x, y) && inside(x - 1, y) && inside(x + 1, y) && inside(x, y - 1) && inside(x, y + 1)));
  const put = (x: number, y: number, c: string): void => { if (interior[y]?.[x]) g[y]![x] = c; };

  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    if (g[y]![x] === null) continue;
    if (!interior[y]![x]) { g[y]![x] = OUTLINE; continue; }
    if (y === HORIZON) { g[y]![x] = '#ffb98a'; continue; }
    const bands = y < HORIZON ? SKY : SEA, [from, colour] = bandAt(bands, y), index = bands.findIndex(b => b[0] === from);
    // the first row of each band is dithered with the band above it, as pixel artists do
    g[y]![x] = y === from && index > 0 && x % 2 === 1 ? bands[index - 1]![1] : colour;
  }
  // clouds, moon, stars, sun, reflection
  for (let x = 3; x <= 7; x++) put(x, 14, '#c870a0'); for (let x = 15; x <= 20; x++) put(x, 15, '#c870a0');
  for (let y = 3; y <= 11; y++) for (let x = 3; x <= 12; x++) if ((x + 0.5 - 7) ** 2 + (y + 0.5 - 7) ** 2 <= 2.9 ** 2 && (x + 0.5 - 8.5) ** 2 + (y + 0.5 - 6.2) ** 2 > 2.6 ** 2) put(x, y, MOON);
  for (const [x, y] of [[17, 5], [16, 5], [18, 5], [17, 4], [17, 6]] as const) put(x, y, x === 17 && y === 5 ? MOON : '#aab0e6');
  put(14, 10, MOON);
  for (let y = 11; y < HORIZON; y++) for (let x = 0; x < W; x++) if ((x + 0.5 - 12) ** 2 + (y + 0.5 - HORIZON) ** 2 <= 36) put(x, y, SUN);
  for (const [y, x0, x1, c] of [[19, 8, 15, '#e8b070'], [20, 9, 14, '#f08a6a'], [21, 10, 13, '#8a6a8a'], [23, 6, 8, '#8a6a8a'], [22, 16, 18, '#8a6a8a']] as const) for (let x = x0; x <= x1; x++) put(x, y, c);
  return g;
}

// 5x7 letters for the wordmark
const GLYPHS: Record<string, string[]> = {
  E: ['#####', '#....', '#....', '####.', '#....', '#....', '#####'],
  V: ['#...#', '#...#', '#...#', '#...#', '#...#', '.#.#.', '..#..'],
  N: ['#...#', '##..#', '#.#.#', '#.#.#', '#..##', '#...#', '#...#'],
  H: ['#...#', '#...#', '#...#', '#####', '#...#', '#...#', '#...#'],
  O: ['.###.', '#...#', '#...#', '#...#', '#...#', '#...#', '.###.'],
  U: ['#...#', '#...#', '#...#', '#...#', '#...#', '#...#', '.###.'],
  R: ['####.', '#...#', '#...#', '####.', '#.#..', '#..#.', '#...#'],
};

export function wordmarkPixels(text: string, colour: string): Grid {
  const letters = Array.from(text).map(ch => { const g = GLYPHS[ch]; if (!g) throw new Error(`no glyph for "${ch}"`); return g; });
  return Array.from({ length: 7 }, (_, y) => letters.flatMap((g, i) => [...(i > 0 ? [null] : []), ...Array.from(g[y]!, c => (c === '#' ? colour : null))]));
}

/** The mark with the wordmark to its right, centred on the mark's height. */
export function bannerPixels(wordColour: string, gap = 4): Grid {
  const mark = markPixels(), word = wordmarkPixels('EVENHOUR', wordColour), top = Math.floor((H - word.length) / 2), wordW = word[0]!.length;
  return mark.map((row, y) => [...row, ...Array<Px>(gap).fill(null), ...(y >= top && y < top + word.length ? word[y - top]! : Array<Px>(wordW).fill(null))]);
}

const esc = (s: string): string => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/** One <rect> per horizontal run of one colour; crisp edges; sized by the viewBox (give `scale` for fixed pixel size). */
export function toSvg(g: Grid, opts: { title: string; scale?: number }): string {
  const h = g.length, w = g[0]!.length, rects: string[] = [];
  g.forEach((row, y) => { let x = 0; while (x < w) { const c = row[x]; if (c === null || c === undefined) { x++; continue; } let e = x; while (e < w && row[e] === c) e++; rects.push(`<rect x="${x}" y="${y}" width="${e - x}" height="1" fill="${c}"/>`); x = e; } });
  const size = opts.scale ? ` width="${w * opts.scale}" height="${h * opts.scale}"` : '';
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}"${size} shape-rendering="crispEdges" role="img" aria-label="${esc(opts.title)}">\n<title>${esc(opts.title)}</title>\n${rects.join('\n')}\n</svg>\n`;
}

// ---- the square app icon -----------------------------------------------------------------------------------------------
// The same scene, but filling the whole square edge to edge (no arch, no outline): phones round or mask the corners themselves.
// The sun, moon and stars stay inside the central 80% (a maskable icon's safe zone).
export const ICON_N = 32;
const ICON_HORIZON = 20;
const ICON_SKY: [number, string][] = [[0, '#1b2250'], [6, '#2c2f6b'], [11, '#5a3f8f'], [15, '#b0568a'], [18, '#f08a6a']];
const ICON_SEA: [number, string][] = [[21, '#3b2f78'], [25, '#2a2a68'], [29, '#1d2255']];

export function iconPixels(): Grid {
  const g: Grid = Array.from({ length: ICON_N }, () => Array<Px>(ICON_N).fill(null));
  for (let y = 0; y < ICON_N; y++) for (let x = 0; x < ICON_N; x++) {
    if (y === ICON_HORIZON) { g[y]![x] = '#ffb98a'; continue; }
    const bands = y < ICON_HORIZON ? ICON_SKY : ICON_SEA, [from, colour] = bandAt(bands, y), index = bands.findIndex(b => b[0] === from);
    g[y]![x] = y === from && index > 0 && x % 2 === 1 ? bands[index - 1]![1] : colour; // the first row of each band is dithered with the one above
  }
  const put = (x: number, y: number, c: string): void => { if (g[y]?.[x] !== undefined) g[y]![x] = c; };
  for (let x = 3; x <= 9; x++) put(x, 16, '#c870a0'); for (let x = 22; x <= 28; x++) put(x, 17, '#c870a0');       // streak clouds
  for (let y = 5; y <= 13; y++) for (let x = 6; x <= 14; x++) if ((x + 0.5 - 10) ** 2 + (y + 0.5 - 9) ** 2 <= 3.6 ** 2 && (x + 0.5 - 11.6) ** 2 + (y + 0.5 - 8.2) ** 2 > 3.2 ** 2) put(x, y, MOON); // the moon
  for (const [x, y] of [[23, 7], [22, 7], [24, 7], [23, 6], [23, 8]] as const) put(x, y, x === 23 && y === 7 ? MOON : '#aab0e6');                  // a star
  put(19, 12, MOON);
  for (let y = 11; y < ICON_HORIZON; y++) for (let x = 0; x < ICON_N; x++) if ((x + 0.5 - 16) ** 2 + (y + 0.5 - ICON_HORIZON) ** 2 <= 8 ** 2) put(x, y, SUN); // the sun, half sunk in the horizon
  for (const [y, x0, x1, c] of [[21, 10, 21, '#e8b070'], [22, 11, 20, '#f08a6a'], [23, 12, 19, '#8a6a8a'], [25, 8, 11, '#8a6a8a'], [26, 21, 25, '#8a6a8a']] as const) for (let x = x0; x <= x1; x++) put(x, y, c); // reflection and shimmer
  return g;
}

const rgb = (hex: string): [number, number, number] => [parseInt(hex.slice(1, 3), 16), parseInt(hex.slice(3, 5), 16), parseInt(hex.slice(5, 7), 16)];

/** The square icon as RGBA at `size` pixels (nearest neighbour: sizes that are a multiple of 32 keep every artwork pixel the same size). */
export function renderIcon(size: number): Uint8Array {
  const out = new Uint8Array(size * size * 4), g = iconPixels();
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) { const [r, gr, b] = rgb(g[Math.floor(y * ICON_N / size)]![Math.floor(x * ICON_N / size)]!); out.set([r, gr, b, 255], (y * size + x) * 4); }
  return out;
}
