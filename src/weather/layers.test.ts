import { describe, expect, test } from 'vitest';
import { DIM_MAX, FOG_MAX, PRECIP_MAX } from '../limits.ts';
import { drawScene } from '../scene.ts';
import { cloudPuffs } from './clouds.ts';
import { buildSnapshot } from '../snapshot.ts';
import { FAIR } from './conditions.ts';
import type { Weather } from './conditions.ts';
import { bodyDim, fogAlpha, precipParticles, SNOW_ROWS_MAX, snowColumns, stepSnow } from './layers.ts';

const W = (o: Partial<Weather>): Weather => ({ ...FAIR, ...o });
const rain3 = W({ precip: 'rain', intensity: 3, cover: 1 }), snow2 = W({ precip: 'snow', intensity: 2, cover: 1 });
const snow = (i: 1 | 2 | 3) => W({ precip: 'snow', intensity: i, cover: 1 });

describe('precipParticles', () => {
  test('nothing for dry weather', () => { expect(precipParticles(FAIR, 200, 80, 0, false)).toEqual([]); });
  test('never below the horizon, whatever the size or time', () => {
    for (const w of [rain3, snow2]) for (const [width, hy] of [[130, 40], [200, 90], [320, 130], [60, 12]] as const) for (let t = 0; t < 40; t += 1.7)
      for (const p of precipParticles(w, width, hy, t, false)) { expect(p.y).toBeGreaterThanOrEqual(0); expect(p.y + p.len).toBeLessThanOrEqual(hy); expect(p.x).toBeGreaterThanOrEqual(-1); expect(p.x).toBeLessThanOrEqual(width); }
  });
  test('heavier weather has more particles', () => {
    const n = (i: 1 | 2 | 3) => precipParticles(W({ precip: 'rain', intensity: i }), 200, 80, 0, false).length;
    expect(n(1)).toBeGreaterThan(0); expect(n(2)).toBeGreaterThan(n(1)); expect(n(3)).toBeGreaterThan(n(2));
  });
  test('the same time gives the same picture, and a later time moves it', () => {
    expect(precipParticles(rain3, 200, 80, 3, false)).toEqual(precipParticles(rain3, 200, 80, 3, false));
    expect(precipParticles(rain3, 200, 80, 3, false)).not.toEqual(precipParticles(rain3, 200, 80, 4, false));
  });
  test('still mode is sparser and does not depend on time', () => {
    expect(precipParticles(rain3, 200, 80, 3, true)).toEqual(precipParticles(rain3, 200, 80, 99, true));
    expect(precipParticles(rain3, 200, 80, 3, true).length).toBeLessThan(precipParticles(rain3, 200, 80, 3, false).length);
  });
  test('rain is a vertical streak, snow a single flake, and alpha stays under the cap', () => {
    for (const p of precipParticles(rain3, 200, 80, 5, false)) { expect(p.len).toBeGreaterThanOrEqual(2); expect(p.len).toBeLessThanOrEqual(3); expect(p.alpha).toBeLessThanOrEqual(PRECIP_MAX); }
    for (const p of precipParticles(snow2, 200, 80, 5, false)) { expect(p.len).toBe(1); expect(p.alpha).toBeLessThanOrEqual(PRECIP_MAX); }
  });
  test('snow sways by at most one pixel either side of its column', () => {
    const base = precipParticles(snow2, 200, 80, 0, true);
    for (let t = 0; t < 60; t += 0.9) { const now = precipParticles(snow2, 200, 80, t, false); for (let i = 0; i < base.length; i++) expect(Math.abs(now[i]!.x - base[i]!.x)).toBeLessThanOrEqual(1); }
  });
});

describe('snow on the ground builds up bit by bit', () => {
  const sum = (v: number[]) => v.reduce((a, b) => a + b, 0);
  test('nothing at zero, and for NaN or negative levels', () => { for (const l of [0, -1, NaN]) expect(sum(snowColumns(l, 40))).toBe(0); });
  test('covers more and more columns as the level rises, never fewer, never over the cap', () => {
    let prev = 0;
    for (let l = 0; l <= SNOW_ROWS_MAX + 1; l += 0.05) { const cols = snowColumns(l, 60), total = sum(cols); expect(total).toBeGreaterThanOrEqual(prev); prev = total; for (const c of cols) expect(c).toBeLessThanOrEqual(SNOW_ROWS_MAX); }
    expect(sum(snowColumns(0.3, 60))).toBeGreaterThan(0); expect(sum(snowColumns(0.3, 60))).toBeLessThan(60); // a dusting: only some columns
    expect(snowColumns(SNOW_ROWS_MAX, 60).every(c => c === SNOW_ROWS_MAX)).toBe(true);
  });
  test('each column only ever grows (a flake never un-lands)', () => {
    let prev = snowColumns(0, 30); for (let l = 0.1; l <= 4; l += 0.1) { const now = snowColumns(l, 30); now.forEach((c, i) => expect(c).toBeGreaterThanOrEqual(prev[i]!)); prev = now; }
  });
  test('snow adds on while it snows, faster when heavier', () => {
    const after = (i: 1 | 2 | 3) => stepSnow(0, 60, snow(i));
    expect(after(1)).toBeGreaterThan(0); expect(after(2)).toBeGreaterThan(after(1)); expect(after(3)).toBeGreaterThan(after(2));
  });
  test('it stays when the snow stops, melts only slowly, never below zero or above the cap', () => {
    expect(stepSnow(2, 60, FAIR)).toBeCloseTo(1.8, 5); expect(stepSnow(2, 60, FAIR)).toBeLessThan(2);
    expect(stepSnow(0.001, 600, FAIR)).toBe(0); expect(stepSnow(SNOW_ROWS_MAX, 6000, snow(3))).toBe(SNOW_ROWS_MAX);
    expect(stepSnow(1, 0, snow(3))).toBe(1); expect(stepSnow(1, NaN, snow(3))).toBe(1); expect(stepSnow(NaN, 10, snow(3))).toBeGreaterThanOrEqual(0);
  });
  test('rain does not add snow', () => { expect(stepSnow(1, 60, rain3)).toBeLessThan(1); });
});

describe('fog and dimming', () => {
  test('fog only when there is fog, and capped', () => { expect(fogAlpha(FAIR)).toBe(0); expect(fogAlpha(W({ fog: true }))).toBeGreaterThan(0); expect(fogAlpha(W({ fog: true }))).toBeLessThanOrEqual(FOG_MAX); });
  test('bodies are not dimmed in clear weather, and dim more with cloud, never past the cap', () => {
    expect(bodyDim(W({ cover: 0.1 }))).toBe(0); expect(bodyDim(W({ cover: 0.6 }))).toBeGreaterThan(0);
    expect(bodyDim(W({ cover: 1 }))).toBeGreaterThan(bodyDim(W({ cover: 0.6 }))); expect(bodyDim(W({ cover: 1, fog: true }))).toBeLessThanOrEqual(DIM_MAX);
  });
});

describe('drawScene leaves the sea and the text area alone', () => {
  type Call = string;
  const record = (weather: Weather, snowLevel = 0): { hy: number; below: Call[]; all: Call[] } => {
    const calls: Call[] = [], lowCalls: Call[] = []; let alpha = 1, style = '';
    const hy = Math.round(100 * 0.5);
    const ctx = {
      set globalAlpha(v: number) { alpha = v; }, get globalAlpha() { return alpha }, set fillStyle(v: string) { style = v; }, get fillStyle() { return style },
      drawImage() {}, save() {}, restore() {}, beginPath() {}, rect() {}, clip() {},
      fillRect(x: number, y: number, w: number, h: number) { const c = `${x},${y},${w},${h},${style},${alpha}`; calls.push(c); if (y >= hy) lowCalls.push(c); if (y < hy && y + h > hy) lowCalls.push('CROSSES ' + c); },
    } as unknown as CanvasRenderingContext2D;
    const snap = buildSnapshot(new Date('2026-06-21T20:30:00Z'), 59.33, 18.07, 'Europe/Stockholm');
    drawScene(ctx, snap, 160, 100, 0.5, 0.3, weather.cover, { w: 0, h: 0 }, 4, {} as CanvasImageSource, weather, false, snowLevel);
    return { hy, below: lowCalls, all: calls };
  };
  test('heavy rain, fog and deep snow change nothing at or below the horizon', () => {
    const fair = record(FAIR), storm = record(W({ precip: 'rain', intensity: 3, fog: true, cover: 1 }), 3);
    expect(storm.below).toEqual(fair.below);
    expect(storm.below.filter(c => c.startsWith('CROSSES'))).toEqual([]);
    expect(storm.all.length).toBeGreaterThan(fair.all.length); // and it did draw something above
  });
});

describe('clouds are in front of the sun and the moon', () => {
  test('every cloud is drawn after the last moon pixel, so a cloud can cover the moon', () => {
    const calls: string[] = []; let alpha = 1, style = '';
    const ctx = { set globalAlpha(v: number) { alpha = v; }, get globalAlpha() { return alpha }, set fillStyle(v: string) { style = v; }, get fillStyle() { return style },
      drawImage() {}, save() {}, restore() {}, beginPath() {}, rect() {}, clip() {}, fillRect(x: number, y: number, w: number, h: number) { calls.push(`${x},${y},${w},${h}|${style}|${alpha}`); } } as unknown as CanvasRenderingContext2D;
    const snap = buildSnapshot(new Date('2026-12-02T16:02:00Z'), 39.74, -104.99, 'America/Denver'), w = 160, h = 100, hy = 50, overcast = W({ cover: 1 });
    drawScene(ctx, snap, w, h, 0.5, 0.3, 1, { w: 0, h: 0 }, 0, {} as CanvasImageSource, overcast, false, 0);
    const puffRects = new Set(cloudPuffs(1, w, hy, 0, false).map(p => `${p.x},${p.y},${p.w},${p.h}`));
    const isCloud = (c: string) => puffRects.has(c.split('|')[0]!) && Number(c.split('|')[2]) >= 0.8;
    const lastMoon = calls.map((c, i) => [c, i] as const).filter(([c]) => c.split('|')[1] === '#eef0ff' && c.startsWith('') && c.split('|')[0]!.endsWith(',1,1')).map(([, i]) => i).pop();
    expect(lastMoon).toBeDefined();
    const cloudIdx = calls.map((c, i) => [c, i] as const).filter(([c]) => isCloud(c)).map(([, i]) => i);
    expect(cloudIdx.length).toBeGreaterThan(0); expect(Math.min(...cloudIdx)).toBeGreaterThan(lastMoon!);
  });
});
