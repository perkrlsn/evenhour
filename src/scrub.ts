// Moving through time: how far a drag or a key goes, and which moment is shown. Pure apart from the idle timer.
import { civilDay } from './snapshot.ts';

export interface Range { min: number; max: number }
const MIN = 60_000, STEP = 5 * MIN, WIDTH_MS = 12 * 60 * MIN, IDLE_MS = 60_000;

/** From the start of today to the last step of tomorrow, in the place's time zone. */
export function scrubRange(now: number, tz: string): Range {
  const today = civilDay(new Date(now), tz), tomorrow = civilDay(new Date(today.end + 3_600_000), tz);
  return { min: today.start, max: tomorrow.end - STEP };
}

const clampTo = (t: number, r: Range): number => Math.max(r.min, Math.min(r.max, t));

/** The moment after dragging `dx` pixels from `start` on a screen `width` pixels wide. */
export function dragTime(start: number, dx: number, width: number, range: Range): number {
  if (width <= 0) return clampTo(start, range);
  return clampTo(Math.round((start + dx / width * WIDTH_MS) / STEP) * STEP, range);
}

export const stepTime = (from: number, dir: -1 | 1, big: boolean, range: Range): number => clampTo(from + dir * (big ? 60 : 15) * MIN, range);

/** A tap or a vertical swipe is not a scrub. */
export const isScrubDrag = (dx: number, dy: number): boolean => Math.abs(dx) >= 8 && Math.abs(dx) > Math.abs(dy);

export const dayWord = (moment: number, now: number, tz: string): 'Today' | 'Tomorrow' => (moment >= civilDay(new Date(now), tz).end ? 'Tomorrow' : 'Today');

export interface Scrub { moment(): number | null; set(t: number): void; reset(): void; clamp(range: Range): void }

/** Holds the scrubbed moment (null: showing now) and returns to now when left alone. */
export function createScrub(deps: { onChange(): void; idleMs?: number }): Scrub {
  let moment: number | null = null, timer: ReturnType<typeof setTimeout> | undefined;
  const reset = (): void => { clearTimeout(timer); if (moment === null) return; moment = null; deps.onChange(); };
  return {
    moment: () => moment,
    set(t) { clearTimeout(timer); timer = setTimeout(reset, deps.idleMs ?? IDLE_MS); moment = t; deps.onChange(); },
    reset,
    clamp(range) { if (moment !== null) moment = clampTo(moment, range); }, // no callback: this is called while drawing
  };
}
