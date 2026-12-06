// Moving through time: how far a drag or a key goes, and which moment is shown. Pure apart from the idle timer.
import { civilDay } from './snapshot.ts';

export interface Range { min: number; max: number }
const MIN = 60_000, STEP = 5 * MIN, WIDTH_MS = 12 * 60 * MIN, IDLE_MS = 60_000;

/** A hundred years either way: a limit for the sake of the date maths, not one anyone meets. The weather runs out after two days; the sky does not. */
export function scrubRange(now: number, _tz: string): Range {
  return { min: now - 100 * 365 * 24 * 3_600_000, max: now + 100 * 365 * 24 * 3_600_000 };
}

const clampTo = (t: number, r: Range): number => Math.max(r.min, Math.min(r.max, t));

/**
 * The moment after dragging `dx` pixels from `start` on a screen `width` pixels wide. It starts fine (about 12 hours a screen) and
 * gets faster the further the finger goes, so one drag can reach days or months: time = 12 h x (e^(8u) - 1) / 8, u = distance / width.
 */
export function dragTime(start: number, dx: number, width: number, range: Range): number {
  if (width <= 0) return clampTo(start, range);
  const u = Math.min(Math.abs(dx) / width, 3), moved = WIDTH_MS * (Math.exp(8 * u) - 1) / 8;
  return clampTo(Math.round((start + Math.sign(dx) * moved) / STEP) * STEP, range);
}

const STEPS = { quarter: 15 * MIN, hour: 60 * MIN, day: 24 * 60 * MIN, week: 7 * 24 * 60 * MIN } as const;
export const stepTime = (from: number, dir: -1 | 1, size: keyof typeof STEPS, range: Range): number => clampTo(from + dir * STEPS[size], range);

/** A tap or a vertical swipe is not a scrub. */
export const isScrubDrag = (dx: number, dy: number): boolean => Math.abs(dx) >= 8 && Math.abs(dx) > Math.abs(dy);

/** Yesterday, Today, Tomorrow, or the date ("Mon 14 Dec", with the year when it is far off), in the place's time zone. */
export function dayWord(moment: number, now: number, tz: string): string {
  const days = Math.round((civilDay(new Date(moment), tz).start - civilDay(new Date(now), tz).start) / (24 * 3_600_000));
  if (days === 0) return 'Today'; if (days === 1) return 'Tomorrow'; if (days === -1) return 'Yesterday';
  const p: Record<string, string> = {};
  for (const x of new Intl.DateTimeFormat('en-GB', { timeZone: tz, weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' }).formatToParts(new Date(moment))) p[x.type] = x.value;
  return `${p.weekday} ${p.day} ${p.month}${Math.abs(days) > 180 ? ' ' + p.year : ''}`;
}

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
