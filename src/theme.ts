// Colours for the overlays (settings panel, tooltip, suggestions): dark glass tinted by the time of day, held to AAA (7:1).
// Every surface text can sit on is checked, including the highlighted suggestion row.
import { READY, aaaReadyFor, lowestReadable, mix, readableOn } from './color.ts';
import type { Palette } from './scene.ts';

export interface Theme {
  panelBg: string; panelSolid: string; panelField: string; panelHover: string;
  panelFg: string; panelDim: string; panelErr: string; panelBorder: string; panelInputBorder: string;
}

export function themeFor(pal: Palette): Theme {
  const prep = (c: string): string => aaaReadyFor(c, v => [v], READY, 'dark');
  const bg = prep(mix(pal.tonal.top, '#000000', 0.4));
  const solid = prep(mix(bg, '#ffffff', 0.08));
  const field = prep(mix(bg, '#ffffff', 0.09));
  const hover = prep(mix(solid, '#ffffff', 0.12)); // the highlighted row: a surface of its own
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
