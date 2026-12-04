import { describe, expect, test } from 'vitest';
import { DIM_MAX, FOG_MAX, PRECIP_MAX } from '../limits.ts';
import { drawScene } from '../scene.ts';
import { cloudPuffs } from './clouds.ts';
import { buildSnapshot } from '../snapshot.ts';
import { FAIR } from './conditions.ts';
import type { Weather } from './conditions.ts';
import { bodyDim, fogAlpha, precipParticles, SNOW_DOWN_MAX, SNOW_ROWS_MAX, SNOW_UP_MAX, snowDrift, stepSnow } from './layers.ts';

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
  test('nothing at zero, and for NaN or negative levels', () => { for (const l of [0, -1, NaN]) { const d = snowDrift(l, 40); expect(sum(d.up) + sum(d.down)).toBe(0); } });
  test('a dusting lands on some columns only', () => {
    const d = snowDrift(0.3, 400), landed = d.up.filter(r => r > 0).length;
    expect(landed).toBeGreaterThan(0); expect(landed).toBeLessThan(200); expect(sum(d.down)).toBe(0);
  });
  test('each column only ever grows (a flake never un-lands), within the caps', () => {
    let prev = snowDrift(0, 400);
    for (let l = 0.05; l <= SNOW_ROWS_MAX + 1; l += 0.05) {
      const now = snowDrift(l, 400);
      now.up.forEach((r, i) => { expect(r).toBeGreaterThanOrEqual(prev.up[i]!); expect(r).toBeLessThanOrEqual(SNOW_UP_MAX); });
      now.down.forEach((r, i) => { expect(r).toBeGreaterThanOrEqual(prev.down[i]!); expect(r).toBeLessThanOrEqual(SNOW_DOWN_MAX); });
      prev = now;
    }
  });
  test('deep snow is uneven drifts, not a straight bar', () => {
    const rows = snowDrift(SNOW_ROWS_MAX, 400).up;
    const bare = rows.filter(r => r === 0).length;
    expect(bare).toBeGreaterThan(0); expect(bare).toBeLessThan(60); // mostly covered, but broken here and there
    expect(Math.max(...rows)).toBeGreaterThanOrEqual(6); // real mounds
    expect(rows.slice(1).filter((r, i) => r !== rows[i]).length).toBeLessThan(170); // rounded, not a comb of teeth
    let run = 1, longest = 1;
    for (let i = 1; i < rows.length; i++) { run = rows[i] === rows[i - 1] ? run + 1 : 1; longest = Math.max(longest, run); expect(Math.abs(rows[i]! - rows[i - 1]!)).toBeLessThanOrEqual(2); }
    expect(longest).toBeLessThanOrEqual(20);
  });
  test('deep snow hangs over the edge in places, only where there is a drift to hang from', () => {
    const d = snowDrift(SNOW_ROWS_MAX, 400), hanging = d.down.filter(r => r > 0).length;
    expect(hanging).toBeGreaterThan(20); expect(hanging).toBeLessThan(240);
    d.down.forEach((r, i) => { if (r > 0) expect(d.up[i]).toBeGreaterThanOrEqual(2); });
  });
  test('the overhang can be limited', () => { for (const max of [0, 1]) expect(Math.max(...snowDrift(SNOW_ROWS_MAX, 400, max).down)).toBe(max); });
  test('snow adds on while it snows, faster when heavier', () => {
    const after = (i: 1 | 2 | 3) => stepSnow(0, 60, snow(i));
    expect(after(1)).toBeGreaterThan(0); expect(after(2)).toBeGreaterThan(after(1)); expect(after(3)).toBeGreaterThan(after(2));
  });
  test('it stays when the snow stops, melts only slowly, never below zero or above the cap', () => {
    expect(stepSnow(2, 3600, FAIR)).toBeCloseTo(2 - 1 / 3, 5);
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

describe('fading', () => {
  test('flakes, fog and dimming scale with how far in they are', () => {
    const full = precipParticles(snow2, 200, 80, 0, true), half = precipParticles({ ...snow2, precipAmount: 0.5 }, 200, 80, 0, true);
    expect(half).toHaveLength(full.length); half.forEach((p, i) => expect(p.alpha).toBeCloseTo(full[i]!.alpha / 2));
    expect(fogAlpha(W({ fog: true, fogAmount: 0.5 }))).toBeCloseTo(fogAlpha(W({ fog: true })) / 2);
    expect(bodyDim(W({ cover: 0, fog: true, fogAmount: 0.5 }))).toBeCloseTo(bodyDim(W({ cover: 0, fog: true })) / 2);
  });
});

describe('drawScene leaves the sea and the text area alone', () => {
  type Call = string;
  const record = (weather: Weather, snowLevel = 0, textFrac = 0.3): { hy: number; below: Call[]; all: Call[] } => {
    const calls: Call[] = [], lowCalls: Call[] = []; let alpha = 1, style = '';
    const hy = Math.round(100 * 0.5);
    const ctx = {
      set globalAlpha(v: number) { alpha = v; }, get globalAlpha() { return alpha }, set fillStyle(v: string) { style = v; }, get fillStyle() { return style },
      drawImage() {}, save() {}, restore() {}, beginPath() {}, rect() {}, clip() {},
      fillRect(x: number, y: number, w: number, h: number) { const c = `${x},${y},${w},${h},${style},${alpha}`; calls.push(c); if (y >= hy) lowCalls.push(c); if (y < hy && y + h > hy) lowCalls.push('CROSSES ' + c); },
    } as unknown as CanvasRenderingContext2D;
    const snap = buildSnapshot(new Date('2026-06-21T20:30:00Z'), 59.33, 18.07, 'Europe/Stockholm');
    drawScene(ctx, snap, 160, 100, 0.5, textFrac, weather.cover, { w: 0, h: 0 }, 4, {} as CanvasImageSource, weather, false, snowLevel);
    return { hy, below: lowCalls, all: calls };
  };
  test('heavy rain and fog change nothing at or below the horizon', () => {
    const fair = record(FAIR), storm = record(W({ precip: 'rain', intensity: 3, fog: true, cover: 1 }));
    expect(storm.below).toEqual(fair.below);
    expect(storm.below.filter(c => c.startsWith('CROSSES'))).toEqual([]);
    expect(storm.all.length).toBeGreaterThan(fair.all.length); // and it did draw something above
  });
  test('deep snow spills just over the edge, never as far as the text, and is drawn last', () => {
    for (const textFrac of [0.3, 0.04]) {
      const bare = record(FAIR, 0, textFrac), deep = record(FAIR, SNOW_ROWS_MAX, textFrac), added = deep.all.slice(bare.all.length);
      expect(deep.all.slice(0, bare.all.length)).toEqual(bare.all); // everything else is untouched and underneath
      const bottoms = added.map(c => { const [, y, , h] = c.split(',').map(Number); return y! + h!; });
      const textTop = deep.hy + Math.floor(textFrac * (100 - deep.hy)) + 3; // where the readout starts
      expect(Math.max(...bottoms)).toBeGreaterThan(deep.hy);
      expect(Math.max(...bottoms)).toBeLessThanOrEqual(Math.min(deep.hy + SNOW_DOWN_MAX, textTop - 3));
    }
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
