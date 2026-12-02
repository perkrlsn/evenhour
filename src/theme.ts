// Colours for the overlays (settings panel, tooltip, suggestions), following the time of day, and held to AAA (7:1):
// a dark glassy panel on dark scenes, a light one on bright scenes. Every surface text can sit on is checked,
// including the highlighted suggestion row.
import { READY, aaaReadyFor, lowestReadable, mix, readableOn } from './color.ts';
import type { Palette } from './scene.ts';

export interface Theme {
  panelBg: string; panelSolid: string; panelField: string; panelHover: string;
  panelFg: string; panelDim: string; panelErr: string; panelBorder: string; panelInputBorder: string;
}

export function themeFor(pal: Palette): Theme {
  const dark = pal.text.light, side = dark ? 'dark' : 'light';
  const prep = (c: string): string => aaaReadyFor(c, v => [v], READY, side);
  const bg = prep(dark ? mix(pal.tonal.top, '#000000', 0.4) : mix(pal.tonal.horizon, '#ffffff', 0.62));
  const solid = prep(dark ? mix(bg, '#ffffff', 0.08) : mix(bg, '#ffffff', 0.4));
  const field = prep(dark ? mix(bg, '#ffffff', 0.09) : mix(bg, '#ffffff', 0.5));
  const hover = prep(dark ? mix(solid, '#ffffff', 0.12) : mix(solid, '#000000', 0.07)); // the highlighted row: a surface of its own
  const surfaces = [bg, solid, field, hover];
  const fg = readableOn(surfaces, pal.tonal.horizon);
  return {
    panelBg: bg, panelSolid: solid, panelField: field, panelHover: hover, panelFg: fg,
    panelDim: lowestReadable(fg, surfaces),
    panelErr: readableOn(surfaces, '#ff6b5a'),
    panelBorder: mix(bg, fg, 0.28),
    panelInputBorder: readableOn([bg, field], mix(fg, bg, 0.45), 3) // the field's edge must be seen: 3:1 (WCAG 1.4.11)
  };
}
