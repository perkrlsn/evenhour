import { describe, expect, test } from 'vitest';
import { contrast } from './color.ts';
import { palette } from './scene.ts';
import { themeFor } from './theme.ts';

const D = Math.PI / 180;
const lum = (hex: string): number => { const n = parseInt(hex.slice(1), 16); return (0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255; };

const pal = (alt: number) => palette({ sun: { altitude: alt * D, azimuth: 0 } }, 0.4);

describe('themeFor', () => {
  test('dark sky -> dark panel, bright sky -> light panel', () => {
    expect(lum(themeFor(pal(-30)).panelBg)).toBeLessThan(0.3); expect(lum(themeFor(pal(45)).panelBg)).toBeGreaterThan(0.6);
  });
  test('every text colour in the panel, tooltip and list is AAA (7:1) on every surface it sits on, all through the day', () => {
    for (let alt = -30; alt <= 60; alt += 1) {
      const t = themeFor(pal(alt)), surfaces = [t.panelBg, t.panelSolid, t.panelField, t.panelHover];
      for (const [name, fg] of [['fg', t.panelFg], ['dim', t.panelDim], ['err', t.panelErr]] as const)
        for (const s of surfaces) expect(contrast(fg, s), `alt ${alt} ${name} on ${s}`).toBeGreaterThanOrEqual(7);
    }
  });
  test('hovered or keyboard-selected suggestion rows are a checked surface: text on them is AAA too', () => {
    for (let alt = -30; alt <= 60; alt += 1) {
      const t = themeFor(pal(alt));
      expect(contrast(t.panelFg, t.panelHover), `alt ${alt} fg on hover`).toBeGreaterThanOrEqual(7);
      expect(contrast(t.panelDim, t.panelHover), `alt ${alt} dim on hover`).toBeGreaterThanOrEqual(7);
      expect(t.panelHover).not.toBe(t.panelSolid); // and it is visibly a highlight
    }
  });
  test('the search field has an edge you can see: 3:1 against the panel and against the field (WCAG non-text contrast)', () => {
    for (let alt = -30; alt <= 60; alt += 1) {
      const t = themeFor(pal(alt));
      expect(contrast(t.panelInputBorder, t.panelBg), `alt ${alt} vs panel`).toBeGreaterThanOrEqual(3);
      expect(contrast(t.panelInputBorder, t.panelField), `alt ${alt} vs field`).toBeGreaterThanOrEqual(3);
    }
  });
  test('the error colour is reddish, the borders are visible but quiet', () => {
    const t = themeFor(pal(0)), [r, g, b] = [1, 3, 5].map(i => parseInt(t.panelErr.slice(i, i + 2), 16)) as [number, number, number];
    expect(r).toBeGreaterThan(g); expect(r).toBeGreaterThan(b);
    expect(contrast(t.panelBorder, t.panelBg)).toBeGreaterThan(1.2); expect(contrast(t.panelBorder, t.panelBg)).toBeLessThan(5);
  });
  test('all colours are #rrggbb', () => { for (const v of Object.values(themeFor(pal(0)))) expect(v).toMatch(/^#[0-9a-f]{6}$/); });
});
