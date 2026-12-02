import { describe, expect, test } from 'vitest';
import { formatClock, utcOffset } from './clock.ts';

describe('formatClock', () => {
  test('time and date in the given zone', () => {
    const d = new Date('2026-12-02T13:32:00Z');
    expect(formatClock(d, 'Europe/Stockholm')).toEqual({ time: '14:32', date: 'Wed 2 Dec' });
    expect(formatClock(d, 'America/New_York')).toEqual({ time: '08:32', date: 'Wed 2 Dec' });
  });
  test('the date rolls over with the zone, and midnight is 00:00', () => {
    expect(formatClock(new Date('2026-12-02T23:30:00Z'), 'Asia/Tokyo')).toEqual({ time: '08:30', date: 'Thu 3 Dec' });
    expect(formatClock(new Date('2026-12-02T23:00:00Z'), 'Europe/Stockholm').time).toBe('00:00');
  });
});

describe('utcOffset', () => {
  test('whole, negative and fractional offsets', () => {
    const winter = new Date('2026-12-02T12:00:00Z'), summer = new Date('2026-07-02T12:00:00Z');
    expect(utcOffset(winter, 'Europe/Stockholm')).toBe('UTC+1'); expect(utcOffset(summer, 'Europe/Stockholm')).toBe('UTC+2');
    expect(utcOffset(winter, 'America/New_York')).toBe('UTC−5'); expect(utcOffset(winter, 'Asia/Kolkata')).toBe('UTC+5:30');
    expect(utcOffset(winter, 'UTC')).toBe('UTC'); expect(utcOffset(winter, 'Asia/Kathmandu')).toBe('UTC+5:45');
  });
});
