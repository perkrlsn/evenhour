import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { createScrub, dayWord, dragTime, isScrubDrag, scrubRange, stepTime } from './scrub.ts';

const H = 3_600_000, MIN = 60_000, TZ = 'Europe/Stockholm', at = (s: string): number => Date.parse(s);

describe('scrubRange', () => {
  test('a hundred years either way: effectively no limit', () => {
    const now = at('2026-12-04T12:34:00Z'), r = scrubRange(now, TZ);
    expect(r.min).toBeLessThanOrEqual(now - 99 * 365 * 24 * H); expect(r.max).toBeGreaterThanOrEqual(now + 99 * 365 * 24 * H);
    expect(Number.isFinite(r.min) && Number.isFinite(r.max)).toBe(true);
  });
});

describe('moving', () => {
  const t = at('2026-12-04T12:00:00Z'), range = scrubRange(t, TZ);
  test('a short drag is fine and slow, right is forward, left is back, the same distance either way', () => {
    const short = dragTime(t, 40, 400, range) - t; // a tenth of the screen
    expect(short).toBeGreaterThan(H); expect(short).toBeLessThan(3 * H);
    expect(dragTime(t, -40, 400, range) - t).toBe(-short);
  });
  test('the further the finger goes, the faster time runs: half a screen is days, a whole screen is months', () => {
    const at = (u: number) => dragTime(t, u * 400, 400, range) - t;
    for (const u of [0.05, 0.1, 0.25, 0.5, 0.75]) expect(at(u + 0.05) / at(u)).toBeGreaterThan((u + 0.05) / u); // faster than steady
    expect(at(0.5)).toBeGreaterThan(48 * H); expect(at(1)).toBeGreaterThan(150 * 24 * H);
    let prev = -1; for (let u = 0; u <= 1; u += 0.01) { expect(at(u)).toBeGreaterThanOrEqual(prev); prev = at(u); }
  });
  test('5-minute steps, and a limit only far beyond what anyone scrubs to', () => {
    expect(dragTime(t + 7000, 1, 400, range) % (5 * MIN)).toBe(0); expect(dragTime(t, 333, 400, range) % (5 * MIN)).toBe(0);
    expect(dragTime(t, 1e9, 400, range)).toBe(range.max); expect(dragTime(t, -1e9, 400, range)).toBe(range.min);
    expect(dragTime(t, 100, 0, range)).toBe(t);
  });
  test('arrows move 15 minutes, an hour with Shift', () => {
    expect(stepTime(t, 1, 'quarter', range)).toBe(t + 15 * MIN); expect(stepTime(t, -1, 'hour', range)).toBe(t - H);
  });
  test('up and down move days, and weeks with Shift', () => {
    expect(stepTime(t, 1, 'day', range)).toBe(t + 24 * H); expect(stepTime(t, -1, 'week', range)).toBe(t - 7 * 24 * H);
    expect(stepTime(range.max, 1, 'week', range)).toBe(range.max);
  });
  test('only a sideways movement starts scrubbing', () => {
    for (const [dx, dy] of [[0, 0], [5, 0], [10, 30]] as const) expect(isScrubDrag(dx, dy)).toBe(false);
    expect(isScrubDrag(-12, 3)).toBe(true);
  });
  test('the day is named in the place\'s time zone: yesterday, today, tomorrow, then the date', () => {
    const now = at('2026-12-04T12:00:00Z'), name = (iso: string) => dayWord(at(iso), now, TZ);
    expect(name('2026-12-03T10:00:00Z')).toBe('Yesterday'); expect(name('2026-12-04T00:00:00Z')).toBe('Today'); expect(name('2026-12-04T23:30:00Z')).toBe('Tomorrow');
    expect(name('2026-12-14T12:00:00Z')).toBe('Mon 14 Dec'); expect(name('2026-11-20T12:00:00Z')).toBe('Fri 20 Nov');
    expect(name('2028-03-01T12:00:00Z')).toBe('Wed 1 Mar 2028'); // far off: the year too
  });
});

describe('createScrub', () => {
  beforeEach(() => vi.useFakeTimers()); afterEach(() => vi.useRealTimers());
  test('returns to now after a minute without input', () => {
    const onChange = vi.fn(), s = createScrub({ onChange });
    s.set(1000); expect(s.moment()).toBe(1000);
    vi.advanceTimersByTime(59_000); s.set(2000); vi.advanceTimersByTime(59_000); expect(s.moment()).toBe(2000);
    vi.advanceTimersByTime(1000); expect(s.moment()).toBeNull(); expect(onChange).toHaveBeenCalledTimes(3);
  });
  test('reset only reports a change when there was something to reset', () => {
    const onChange = vi.fn(), s = createScrub({ onChange }); s.reset(); expect(onChange).not.toHaveBeenCalled();
  });
  test('a moment that fell out of the range is pulled back in', () => {
    const s = createScrub({ onChange: () => {} }); s.set(1000); s.clamp({ min: 5000, max: 9000 }); expect(s.moment()).toBe(5000);
    s.reset(); s.clamp({ min: 5000, max: 9000 }); expect(s.moment()).toBeNull();
  });
});
