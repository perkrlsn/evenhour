import { describe, expect, test } from 'vitest';
import { ANGULAR_RADIUS, REFRACTION, bodyRadius, bodyScreenPos, horizonColor, horizonFraction, layout, moonLit, moonRadius, pixelScale, skyColor, starTouchesCorner, textFraction } from './scene.ts';

const D = Math.PI / 180;

describe('skyColor', () => {
  test('differs across twilight stages, constant in full night, #rrggbb', () => {
    expect(new Set([-20, -3, 0, 10, 60].map(a => skyColor(a * D))).size).toBe(5);
    expect(skyColor(-20 * D)).toBe(skyColor(-30 * D));
    expect(skyColor(5 * D)).toMatch(/^#[0-9a-f]{6}$/);
  });
  test('horizonColor differs from the sky overhead at night', () => { expect(horizonColor(-20 * D)).not.toBe(skyColor(-20 * D)); });
});

describe('layout', () => {
  test('horizon sits at 58% height; the line is centred, narrow and capped', () => {
    const a = layout(160, 90), b = layout(1000, 500);
    expect(a.horizonY).toBe(Math.round(90 * 0.58)); expect(a.cx).toBe(80);
    expect(a.halfWidth).toBeLessThanOrEqual(160 * 0.3); expect(b.halfWidth).toBe(64);
  });
});

describe('bodyScreenPos', () => {
  // The discs are huge next to their real size (about 0.5 degrees), so the horizon crossing is drawn to scale with the DISC, not the sky:
  // the disc slides through the horizon over the last few degrees, and is fully hidden exactly at the sunset the page prints.
  const L400 = layout(400, 200), hy = L400.horizonY, R = 8;
  const at = (altDeg: number, r = R) => bodyScreenPos(altDeg * D, Math.PI, 400, 200, Math.PI, 0.58, r);

  test('it sinks and rises gradually, over minutes of dragging, never popping in or out', () => {
    for (const r of [8, 14, 28]) {
      for (let alt = -0.833; alt < 3; alt += 0.25) expect(at(alt, r).y - at(alt + 0.25, r).y, `alt ${alt} r ${r}`).toBeLessThanOrEqual(Math.ceil(r / 4));
      expect(at(1, r).y + r, `half way, r ${r}`).toBeGreaterThan(hy); // still partly under the horizon a degree up
    }
  });
  test('at the printed sunset or sunrise moment (altitude -0.833 degrees) the disc is just gone, and a hair earlier it is a sliver', () => {
    expect(at(-0.84).visible).toBe(false); expect(at(-0.7).visible).toBe(true); expect(at(-0.833).y - R).toBeGreaterThanOrEqual(hy - 1); // tangent from below at the printed moment
  });
  test('a body a few degrees up is fully above the horizon: no half-sunk sun 90 minutes before sunset', () => {
    for (const alt of [3, 6, 20]) { const p = at(alt); expect(p.y + R, `alt ${alt}`).toBeLessThanOrEqual(hy); expect(p.visible).toBe(true); }
  });
  test('a body well below the horizon is not drawn, in every disc size (the moon 9.5 degrees down at Kiruna)', () => {
    for (const alt of [-2, -9.5, -30]) for (const r of [4, 8, 20]) expect(at(alt, r).visible, `alt ${alt} r ${r}`).toBe(false);
  });
  test('rises monotonically: higher altitude, smaller y', () => {
    let prev = Infinity; for (let alt = -5; alt <= 90; alt += 0.5) { const y = at(alt).y; expect(y).toBeLessThanOrEqual(prev); prev = y; }
  });
  test('the angular radius is about a quarter of a degree and refraction about half a degree (together the 0.833 degrees used for sunrise)', () => {
    expect((ANGULAR_RADIUS + REFRACTION) / D).toBeCloseTo(0.833, 2);
  });
  test('a larger disc still fits under the top of the canvas at the zenith', () => {
    expect(bodyScreenPos(Math.PI / 2, Math.PI, 400, 200, Math.PI, 0.58, 20).y).toBeGreaterThanOrEqual(20 + 4);
  });
  test('east is left, west is right', () => {
    expect(bodyScreenPos(0.5, Math.PI / 2, 160, 90).x).toBeLessThan(80);
    expect(bodyScreenPos(0.5, 3 * Math.PI / 2, 160, 90).x).toBeGreaterThan(80);
  });
  test('bodies behind the viewer stay on the canvas', () => {
    const p = bodyScreenPos(0.3, 0, 160, 90); expect(p.x).toBeGreaterThanOrEqual(0); expect(p.x).toBeLessThanOrEqual(160);
  });
  test('facing north: path across noon is monotonic left to right with no jump', () => {
    const xs = [-80, -40, -10, 0, 10, 40, 80].map(d => bodyScreenPos(0.8, d * D + 2 * Math.PI, 160, 90, 0).x);
    for (let i = 1; i < xs.length; i++) expect(xs[i]!).toBeGreaterThan(xs[i - 1]!);
    expect(xs[3]).toBe(80);
  });
  test('facing north: east is on the right, west on the left', () => {
    expect(bodyScreenPos(0.5, Math.PI / 2, 160, 90, 0).x).toBeGreaterThan(80);
    expect(bodyScreenPos(0.5, 3 * Math.PI / 2, 160, 90, 0).x).toBeLessThan(80);
  });
  test('rising and setting stay within the horizon line extent', () => {
    const L = layout(400, 200);
    for (const az of [Math.PI / 2, 3 * Math.PI / 2]) expect(Math.abs(bodyScreenPos(0, az, 400, 200).x - L.cx)).toBeLessThanOrEqual(L.halfWidth);
  });
});

describe('moonLit', () => {
  test('new is dark and full is lit, whichever way the lit edge points', () => {
    for (const th of [0, 1, 2.5, -2]) { expect(moonLit(0, 0, 4, 0, th)).toBe(false); expect(moonLit(0, 0, 4, 0.5, th)).toBe(true); expect(moonLit(0, 0, 4, 1, th)).toBe(false); }
  });
  test('a quarter lights the half toward the lit edge: right, left, up, down', () => {
    // pixel coordinates: x to the right, y down (screen); the lit-edge direction is counterclockwise from right with y up
    expect([moonLit(2, 0, 4, 0.25, 0), moonLit(-2, 0, 4, 0.25, 0)]).toEqual([true, false]);               // right
    expect([moonLit(-2, 0, 4, 0.25, Math.PI), moonLit(2, 0, 4, 0.25, Math.PI)]).toEqual([true, false]);   // left (southern-hemisphere waxing)
    expect([moonLit(0, -2, 4, 0.25, Math.PI / 2), moonLit(0, 2, 4, 0.25, Math.PI / 2)]).toEqual([true, false]); // up
    expect([moonLit(0, 2, 4, 0.25, -Math.PI / 2), moonLit(0, -2, 4, 0.25, -Math.PI / 2)]).toEqual([true, false]); // down: a bowl
  });
  test('a waning phase (fraction > 0.5) is the same shape as its waxing mirror; only the lit-edge direction says which side', () => {
    expect(moonLit(2, 0, 4, 0.75, 0)).toBe(moonLit(2, 0, 4, 0.25, 0));
  });
  test('a crescent lights less than a half and a gibbous more', () => {
    const count = (f: number): number => { let n = 0; for (let y = -4; y <= 4; y++) for (let x = -4; x <= 4; x++) if (x * x + y * y <= 16 && moonLit(x, y, 4, f, 0)) n++; return n; };
    expect(count(0.1)).toBeLessThan(count(0.25)); expect(count(0.4)).toBeGreaterThan(count(0.25));
  });
});


describe('bodyRadius and moonRadius', () => {
  test('the sun is about 7% of the canvas width (8 to 28 logical px), never taller than a fifth of the sky', () => {
    expect(bodyRadius(300, 190)).toBe(19);  // the sky limits it (190 x 0.1)
    expect(bodyRadius(300, 400)).toBe(21);  // 7% of the width
    expect(bodyRadius(130, 100)).toBe(9);   // phone portrait
    expect(bodyRadius(60, 40)).toBe(8);     // floor
    expect(bodyRadius(900, 900)).toBe(28);  // cap
  });
  test('short landscape screens get a small sun, since their sky is short', () => { expect(bodyRadius(281, 52)).toBe(8); });
  test('the moon is 80% of the sun', () => { expect(moonRadius(20)).toBe(16); expect(moonRadius(8)).toBe(6); });
});

describe('the sun and moon look the same height on a desktop as on a phone', () => {
  const VIEWPORTS = [[376, 934], [390, 750], [1280, 640], [1500, 930], [1920, 1080], [2560, 1440], [3840, 2160]] as const;
  /** Height of a body's lower edge above the horizon, as a share of the sky, for a real viewport. */
  function lowerEdge(cssW: number, cssH: number, altitudeDeg: number): { share: number; diameter: number } {
    const P = pixelScale(cssW, cssH), w = Math.ceil(cssW / P), h = Math.ceil(cssH / P), hf = horizonFraction(cssH), hy = Math.round(h * hf), r = bodyRadius(w, hy);
    const pos = bodyScreenPos(altitudeDeg * Math.PI / 180, Math.PI, w, h, Math.PI, hf, r);
    return { share: (hy - pos.y - r) / hy, diameter: (2 * r) / hy };
  }
  test('a disc is never more than about a fifth of the sky tall', () => { for (const [w, h] of VIEWPORTS) expect(lowerEdge(w, h, 20).diameter).toBeLessThanOrEqual(0.22); });
  test('at the same altitude the lower edge sits at about the same height on every screen (the moon at 19.5 degrees must not look like it rests on the horizon)', () => {
    const phone = lowerEdge(376, 934, 19.5).share;
    for (const [w, h] of VIEWPORTS) expect(Math.abs(lowerEdge(w, h, 19.5).share - phone)).toBeLessThan(0.035);
  });
});

describe('textFraction: where the readout starts on the sea (0 at the horizon, 1 at the bottom)', () => {
  test('converts the readout top in CSS pixels into a fraction of the sea', () => {
    // 1200x760, scale 4 -> canvas 300x190, horizon .5 -> 95; readout top at css 416 -> row 104, and the AAA-prepared zone
    // starts 3 rows above it so no pixel near the first line is half-prepared
    expect(textFraction(416, 4, 190, 0.5)).toBeCloseTo((104 - 3 - 95) / (190 - 95), 5);
  });
  test('a zero-size or broken viewport gives a safe default instead of NaN', () => {
    for (const [top, scale, h, horizon] of [[100, 4, 0, 0.5], [100, 0, 190, 0.5], [Number.NaN, 4, 190, 0.5], [100, 4, 1, 0.5]] as const) { const f = textFraction(top, scale, h, horizon); expect(Number.isFinite(f), `${top} ${scale} ${h}`).toBe(true); expect(f).toBeGreaterThanOrEqual(0.02); expect(f).toBeLessThanOrEqual(0.9); }
  });
  test('is clamped to a sensible range', () => { expect(textFraction(0, 4, 190, 0.5)).toBe(0.02); expect(textFraction(10000, 4, 190, 0.5)).toBe(0.9); });
});

describe('pixelScale', () => {
  test('grows with the shorter viewport side, between 3 and 6 CSS px per logical pixel', () => {
    expect(pixelScale(390, 844)).toBe(3);      // phone portrait
    expect(pixelScale(844, 390)).toBe(3);      // phone landscape
    expect(pixelScale(1200, 760)).toBe(4);     // laptop
    expect(pixelScale(1920, 1080)).toBe(6);    // desktop
    expect(pixelScale(3840, 2160)).toBe(6);    // capped
    expect(pixelScale(200, 200)).toBe(3);      // floored
  });
});

describe('horizonFraction and layout', () => {
  test('the horizon rises as the viewport gets shorter, to leave room for the readout (style.css mirrors the breakpoints)', () => {
    expect([1080, 900, 821].map(horizonFraction)).toEqual([0.58, 0.58, 0.58]);
    expect([820, 667, 521].map(horizonFraction)).toEqual([0.5, 0.5, 0.5]);
    expect([520, 390, 360].map(horizonFraction)).toEqual([0.4, 0.4, 0.4]);
  });
  test('layout and bodyScreenPos honour a custom horizon fraction', () => {
    expect(layout(160, 100, 0.4).horizonY).toBe(40);
    expect(bodyScreenPos(-0.833 * D, Math.PI, 160, 100, Math.PI, 0.4).y).toBe(40 + 8); // just set: tangent from below
  });
});

describe('starTouchesCorner: no star, or its 1px sparkle arms, may sit behind the settings icon', () => {
  const corner = { w: 20, h: 18 }; // a 20x18 logical-pixel box in the top-right of a 300-wide canvas: x >= 280, y <= 18
  test('stars inside the box are in it, stars well outside are not', () => {
    expect(starTouchesCorner(290, 5, 300, corner)).toBe(true); expect(starTouchesCorner(150, 5, 300, corner)).toBe(false); expect(starTouchesCorner(290, 60, 300, corner)).toBe(false);
  });
  test('a star one pixel outside the box still counts, because a bright star has arms one pixel long', () => {
    expect(starTouchesCorner(279, 10, 300, corner)).toBe(true); expect(starTouchesCorner(290, 19, 300, corner)).toBe(true);
    expect(starTouchesCorner(278, 10, 300, corner)).toBe(false); expect(starTouchesCorner(290, 20, 300, corner)).toBe(false);
  });
});
