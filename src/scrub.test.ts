import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { createScrub, dayWord, dragTime, isScrubDrag, scrubRange, stepTime } from './scrub.ts';

const H = 3_600_000, MIN = 60_000, TZ = 'Europe/Stockholm', at = (s: string): number => Date.parse(s);
const range = scrubRange(at('2026-12-04T12:34:00Z'), TZ);

describe('scrubRange', () => {
  test('from local midnight today to the last step of tomorrow', () => {
    expect(range.min).toBe(at('2026-12-03T23:00:00Z')); expect(range.max).toBe(at('2026-12-05T23:00:00Z') - 5 * MIN);
  });
  test('short and long DST days', () => {
    for (const [now, hours] of [['2027-03-28T12:00:00Z', 23 + 24], ['2026-10-25T12:00:00Z', 25 + 24]] as const) {
      const r = scrubRange(at(now), TZ); expect((r.max + 5 * MIN - r.min) / H).toBe(hours);
    }
  });
});

describe('moving', () => {
  const t = at('2026-12-04T12:00:00Z');
  test('one screen width is 12 hours, right is forward', () => { expect(dragTime(t, 400, 400, range)).toBe(t + 12 * H); expect(dragTime(t, -200, 400, range)).toBe(t - 6 * H); });
  test('5-minute steps, inside the range', () => {
    expect(dragTime(t + 7000, 1, 400, range) % (5 * MIN)).toBe(0);
    expect(dragTime(t, 1e6, 400, range)).toBe(range.max); expect(dragTime(t, -1e6, 400, range)).toBe(range.min);
    expect(dragTime(t, 100, 0, range)).toBe(t);
  });
  test('arrows move 15 minutes, or an hour', () => {
    expect(stepTime(t, 1, false, range)).toBe(t + 15 * MIN); expect(stepTime(t, -1, true, range)).toBe(t - H); expect(stepTime(range.max, 1, true, range)).toBe(range.max);
  });
  test('only a sideways movement starts scrubbing', () => {
    for (const [dx, dy] of [[0, 0], [5, 0], [10, 30]] as const) expect(isScrubDrag(dx, dy)).toBe(false);
    expect(isScrubDrag(-12, 3)).toBe(true);
  });
  test('the day is named in the place\'s time zone', () => {
    const now = at('2026-12-04T12:00:00Z');
    expect(dayWord(at('2026-12-04T00:00:00Z'), now, TZ)).toBe('Today'); expect(dayWord(at('2026-12-04T23:30:00Z'), now, TZ)).toBe('Tomorrow');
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
