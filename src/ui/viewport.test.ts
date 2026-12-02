import { describe, expect, test } from 'vitest';
import { fullHeight, listMaxHeight, pageBackground, shouldRefit } from './viewport.ts';

describe('shouldRefit: the keyboard must not shrink the scene', () => {
  test('a width change always refits (rotation, resizing a window), even while typing', () => {
    expect(shouldRefit({ w: 390, h: 844 }, { w: 844, h: 390 }, true)).toBe(true); expect(shouldRefit({ w: 390, h: 844 }, { w: 400, h: 844 }, false)).toBe(true);
  });
  test('a height-only change while an input has focus is the keyboard: do not refit', () => { expect(shouldRefit({ w: 390, h: 844 }, { w: 390, h: 520 }, true)).toBe(false); });
  test('a height-only change otherwise is real (browser bars, window resize): refit', () => { expect(shouldRefit({ w: 390, h: 844 }, { w: 390, h: 760 }, false)).toBe(true); });
  test('no change, no refit', () => { expect(shouldRefit({ w: 390, h: 844 }, { w: 390, h: 844 }, false)).toBe(false); expect(shouldRefit({ w: 390, h: 844 }, { w: 390, h: 844 }, true)).toBe(false); });
});

describe('listMaxHeight: the suggestion list stays above the keyboard', () => {
  test('the space from the top of the list to the bottom of the visible area, minus a margin', () => { expect(listMaxHeight({ height: 300, offsetTop: 0 }, 120)).toBe(172); });
  test('never more than the cap on a tall screen', () => { expect(listMaxHeight({ height: 900, offsetTop: 0 }, 120)).toBe(288); });
  test('never less than 96, even with the keyboard up on a short screen', () => { expect(listMaxHeight({ height: 160, offsetTop: 0 }, 140)).toBe(96); });
  test('counts the offset when the visible area has scrolled', () => { expect(listMaxHeight({ height: 300, offsetTop: 50 }, 120)).toBe(222); });
  test('garbage in, a safe number out', () => { expect(listMaxHeight({ height: NaN, offsetTop: 0 }, 120)).toBe(288); });
});

describe('fullHeight: the scene covers the whole screen in an installed app', () => {
  test('uses the large-viewport probe when it is taller than the window (an installed iOS app can report a short window)', () => { expect(fullHeight(852, 770)).toBe(852); });
  test('is just the window height when the probe agrees, or cannot measure (0, NaN)', () => { expect(fullHeight(770, 770)).toBe(770); expect(fullHeight(0, 770)).toBe(770); expect(fullHeight(NaN, 770)).toBe(770); });
  test('never shrinks below the window', () => { expect(fullHeight(500, 770)).toBe(770); });
});

describe('pageBackground: iOS colours the areas outside the page from a solid root background', () => {
  test('a plain hex colour is used as it is', () => { expect(pageBackground('#162138')).toBe('#162138'); expect(pageBackground('#ABCDEF')).toBe('#ABCDEF'); });
  test('never a gradient or anything else: iOS cannot read a single colour from those and falls back to white or grey', () => {
    for (const bad of ['linear-gradient(#000 50%, #fff 50%)', 'rgb(1, 2, 3)', '', 'red', '#fff', undefined as unknown as string]) expect(pageBackground(bad)).toBe('#1b2250');
  });
});
