import { describe, expect, test } from 'vitest';
import { moonInfo, nextPhase } from './moon.ts';

const DAY = 86_400_000;
const near = (a: Date, iso: string, days = 1): void => expect(Math.abs(a.getTime() - new Date(iso).getTime())).toBeLessThanOrEqual(days * DAY);

describe('nextPhase', () => {
  test('finds the next full and new moon (2026-12-02 -> full 24 Dec, new 9 Dec)', () => {
    const from = new Date('2026-12-02T12:00:00Z');
    near(nextPhase(from, 'full'), '2026-12-24T01:28:00Z'); near(nextPhase(from, 'new'), '2026-12-09T00:52:00Z');
  });
  test('just after a full moon the next one is about a month away', () => {
    const justAfter = new Date('2026-01-03T22:00:00Z'); // 12 h after the almanac full moon
    const gap = (nextPhase(justAfter, 'full').getTime() - justAfter.getTime()) / DAY;
    expect(gap).toBeGreaterThan(28); expect(gap).toBeLessThan(30);
  });
  test('is always within one synodic month (~29.6 days)', () => {
    for (let i = 0; i < 60; i++) {
      const from = new Date(Date.UTC(2026, 0, 1 + i * 6)), n = nextPhase(from, 'new').getTime() - from.getTime();
      expect(n).toBeGreaterThan(0); expect(n).toBeLessThan(30 * DAY);
    }
  });
});

describe('moonInfo', () => {
  const info = moonInfo(new Date('2026-12-02T12:00:00Z'), 'Europe/Stockholm');
  test('describes the phase in words and numbers', () => {
    expect(info.name).toBe('Last quarter'); expect(info.waxing).toBe(false);
    expect(info.litPercent).toBeGreaterThanOrEqual(30); expect(info.litPercent).toBeLessThanOrEqual(55);
    expect(info.ageDays).toBeGreaterThan(20); expect(info.ageDays).toBeLessThan(24);
    expect(info.blurb.length).toBeGreaterThan(30);
  });
  test('says when the next full and new moon are, in the location time zone', () => {
    expect(info.next.full.date).toBe('24 Dec'); expect(info.next.full.inDays).toBeGreaterThanOrEqual(21); expect(info.next.full.inDays).toBeLessThanOrEqual(23);
    expect(info.next.new.date).toBe('9 Dec'); expect(info.next.new.inDays).toBeGreaterThanOrEqual(6); expect(info.next.new.inDays).toBeLessThanOrEqual(8);
  });
  test('every phase of the cycle has a distinct explanation', () => {
    const blurbs = new Set<string>();
    for (let i = 0; i < 8; i++) blurbs.add(moonInfo(new Date(Date.UTC(2026, 0, 3) + i * 3.7 * DAY), 'UTC').blurb);
    expect(blurbs.size).toBe(8);
  });
  test('waxing is true before the full moon and false after it', () => {
    expect(moonInfo(new Date('2026-12-20T12:00:00Z'), 'UTC').waxing).toBe(true);
    expect(moonInfo(new Date('2026-12-28T12:00:00Z'), 'UTC').waxing).toBe(false);
  });
});

describe('the explanations do not state rise and set times as facts', () => {
  test('any blurb that mentions when the moon rises or sets says "usually" (high latitudes and seasons vary by hours; the real times are in the readout)', () => {
    for (let i = 0; i < 8; i++) {
      const b = moonInfo(new Date(Date.UTC(2026, 0, 3) + i * 3.7 * 86_400_000), 'UTC').blurb;
      if (/\b(rises?|sets?)\b/i.test(b)) expect(b, b).toMatch(/usually/i);
    }
  });
});
