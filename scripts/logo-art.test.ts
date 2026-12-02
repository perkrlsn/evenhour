import { describe, expect, test } from 'vitest';
import { H, ICON_N, OUTLINE, SUN, MOON, iconPixels, markPixels, renderIcon, W, toSvg, wordmarkPixels } from './logo-art.ts';

const mark = markPixels();
const filled = (x: number, y: number): boolean => mark[y]![x] !== null;

describe('the Evenhour mark', () => {
  test('has the documented size and every row has the same width', () => {
    expect(mark).toHaveLength(H); for (const row of mark) expect(row).toHaveLength(W);
  });
  test('is shaped, not a square and not a circle: an arch with a rounded top and a flat base', () => {
    expect(filled(0, 0)).toBe(false); expect(filled(W - 1, 0)).toBe(false);              // the top corners are cut away (not a square)
    expect(filled(0, H - 1)).toBe(true); expect(filled(W - 1, H - 1)).toBe(true);         // the base is flat and full width (not a circle)
    expect(filled(W / 2, 0)).toBe(true);                                                  // the crown is at the middle
    for (let y = H - 8; y < H; y++) expect(mark[y]!.every(c => c !== null)).toBe(true);   // straight sides at the bottom
  });
  test('is symmetric in its outline', () => {
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) expect(filled(x, y)).toBe(filled(W - 1 - x, y));
  });
  test('shows what the app shows: a sun on the horizon, a moon, a star, and the sun reflected in the water', () => {
    const colours = new Set(mark.flat().filter((c): c is string => c !== null));
    expect(colours.has('#ffd97a')).toBe(true);   // the sun
    expect(colours.has('#eef0ff')).toBe(true);   // the moon and the star
    const sunRows = mark.map((r, y) => [y, r.filter(c => c === '#ffd97a').length] as const).filter(([, n]) => n > 0);
    expect(Math.max(...sunRows.map(([y]) => y))).toBeLessThan(H * 0.7); // the sun sits above the water
  });
  test('uses a small palette, like the pixel art it comes from', () => {
    expect(new Set(mark.flat().filter(c => c !== null)).size).toBeLessThanOrEqual(16);
  });
  test('every colour is a 6-digit hex', () => { for (const c of mark.flat()) if (c !== null) expect(c).toMatch(/^#[0-9a-f]{6}$/); });
});

describe('the wordmark', () => {
  test('spells EVENHOUR in 5x7 letters with one blank column between them', () => {
    const w = wordmarkPixels('EVENHOUR', '#5b67d6');
    expect(w).toHaveLength(7); expect(w[0]).toHaveLength(8 * 5 + 7);
    expect(w[0]!.slice(0, 5).every(c => c === '#5b67d6')).toBe(true); // the top bar of the first E
    expect(w.every(r => r[5] === null)).toBe(true);                    // the gap after it
  });
  test('refuses letters it has no glyph for', () => { expect(() => wordmarkPixels('EVEN?', '#fff')).toThrow(); });
});

describe('toSvg', () => {
  test('draws crisp rectangles in a viewBox of the pixel grid, merging runs, and nothing for empty cells', () => {
    const svg = toSvg([[null, '#ff0000', '#ff0000'], ['#00ff00', null, null]], { title: 'T' });
    expect(svg).toContain('viewBox="0 0 3 2"'); expect(svg).toContain('shape-rendering="crispEdges"'); expect(svg).toContain('<title>T</title>');
    expect(svg).toContain('<rect x="1" y="0" width="2" height="1" fill="#ff0000"/>'); expect(svg).toContain('<rect x="0" y="1" width="1" height="1" fill="#00ff00"/>');
    expect((svg.match(/<rect/g) ?? []).length).toBe(2);
  });
  test('escapes the title', () => { expect(toSvg([['#000000']], { title: 'a<b&c' })).toContain('<title>a&lt;b&amp;c</title>'); });
});

describe('the square app icon: the scene fills the whole square', () => {
  const g = iconPixels();
  test('is a full square grid with a colour in every cell (no transparent corners)', () => { expect(g).toHaveLength(ICON_N); for (const row of g) { expect(row).toHaveLength(ICON_N); expect(row.every(c => c !== null)).toBe(true); } });
  test('has no outline or border anywhere: the dark outline colour of the arch is not used, and the edge is sky and sea, not a frame', () => {
    expect(g.flat()).not.toContain(OUTLINE);
    const edge = [...g[0]!, ...g[ICON_N - 1]!, ...g.map(r => r[0]!), ...g.map(r => r[ICON_N - 1]!)];
    expect(new Set(edge).size).toBeGreaterThan(4); // a different sky or sea colour all the way round, not one frame colour
  });
  test('shows sky above, sea below: dark at the top, the horizon about two thirds down, the sun sitting on it', () => {
    expect(g[0]![0]).toBe('#1b2250'); const sunRows = g.map((r, y) => [y, r.filter(c => c === SUN).length] as const).filter(([, n]) => n > 0).map(([y]) => y);
    expect(Math.max(...sunRows)).toBeGreaterThan(ICON_N * 0.5); expect(Math.max(...sunRows)).toBeLessThan(ICON_N * 0.75); expect(Math.min(...sunRows)).toBeGreaterThan(ICON_N * 0.25);
  });
  test('the sun and the moon stay inside the central safe zone (a circle of 80% of the width), so a phone mask never cuts them', () => {
    const c = (ICON_N - 1) / 2; g.forEach((row, y) => row.forEach((p, x) => { if (p === SUN || p === MOON) expect(Math.hypot(x - c, y - c)).toBeLessThanOrEqual(ICON_N * 0.4 + 0.5); }));
  });
  test('a small palette', () => { expect(new Set(g.flat()).size).toBeLessThanOrEqual(16); });
});

describe('renderIcon', () => {
  const at = (rgba: Uint8Array, size: number, x: number, y: number): number[] => Array.from(rgba.slice((y * size + x) * 4, (y * size + x) * 4 + 4));
  test('RGBA of the right length, opaque everywhere, with the top-left sky colour in the corner', () => {
    for (const size of [180, 192, 512]) { const icon = renderIcon(size); expect(icon).toHaveLength(size * size * 4); for (let i = 3; i < icon.length; i += 4) if (icon[i] !== 255) throw new Error(`transparent pixel in ${size}`); expect(at(icon, size, 0, 0)).toEqual([0x1b, 0x22, 0x50, 255]); }
  });
  test('whole-number sizes keep every artwork pixel the same size (192 = 32 x 6, 512 = 32 x 16)', () => {
    const icon = renderIcon(192); for (let y = 0; y < 192; y += 6) for (let x = 0; x < 192; x += 6) for (const [dx, dy] of [[1, 1], [5, 5], [3, 2]] as const) expect(at(icon, 192, x + dx, y + dy)).toEqual(at(icon, 192, x, y));
  });
});
