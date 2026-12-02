// How strongly a body's reflection shows at depth f in the sea (0 at the horizon, 1 at the bottom).
// It is bright near the horizon, fades out before the text starts, and behind the text never exceeds REFLECTION_TAIL x
// strength (limits.ts): the text colours are checked against exactly that.
import { REFLECTION_TAIL } from './limits.ts';
const smooth = (a: number, b: number, x: number): number => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

export function reflectionAlpha(f: number, textFrac: number, strength: number): number {
  return strength * (0.7 * (1 - smooth(0, Math.max(0.02, textFrac), f)) + REFLECTION_TAIL * (1 - f));
}
