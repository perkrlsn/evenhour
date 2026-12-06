import { readFileSync } from 'node:fs';
import { describe, expect, test } from 'vitest';

const css = readFileSync(new URL('../style.css', import.meta.url), 'utf8');

/** The text of the first `@media (max-width: 520px) { ... }` block, found by matching braces. */
function phoneBlock(): string {
  const start = css.indexOf('@media (max-width: 520px)'); if (start < 0) return '';
  let depth = 0, i = css.indexOf('{', start);
  for (const from = i; i < css.length; i++) { if (css[i] === '{') depth++; else if (css[i] === '}' && --depth === 0) return css.slice(from + 1, i); }
  return '';
}
const rule = (block: string, selector: string): string => { const m = new RegExp(`(?:^|[}\\s])${selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*\\{([^}]*)\\}`).exec(block); return m ? m[1]! : ''; };

describe('the settings panel on a phone (max-width 520px)', () => {
  const block = phoneBlock();
  test('there is a phone block', () => { expect(block.length).toBeGreaterThan(0); });
  test('the panel spans the screen minus a 12px margin each side, safe areas included', () => {
    const r = rule(block, '.panel'); expect(r).toMatch(/left:\s*calc\(12px \+ env\(safe-area-inset-left\)\)/); expect(r).toMatch(/right:\s*calc\(12px \+ env\(safe-area-inset-right\)\)/); expect(r).toMatch(/width:\s*auto/);
  });
  test('the search field is 48px tall with 18px text (never under 16px, which makes iOS zoom the page)', () => { const r = rule(block, '#q'); expect(r).toMatch(/height:\s*48px/); expect(r).toMatch(/font-size:\s*18px/); });
  test('tap targets are at least 44px: location button, option rows, cog; suggestions 48px', () => {
    expect(rule(block, '.locate')).toMatch(/width:\s*44px[^}]*height:\s*44px|height:\s*44px[^}]*width:\s*44px/); expect(rule(block, '.opt')).toMatch(/min-height:\s*44px/);
    expect(rule(block, '.cog')).toMatch(/width:\s*44px[^}]*height:\s*44px|height:\s*44px[^}]*width:\s*44px/); expect(rule(block, '.list li')).toMatch(/min-height:\s*48px/);
  });
});

test('the search field text is never smaller than 16px anywhere', () => {
  for (const m of css.matchAll(/#q\s*\{([^}]*)\}/g)) { const f = /font:\s*\d+\s+(\d+)px/.exec(m[1]!), s = /font-size:\s*(\d+)px/.exec(m[1]!); for (const x of [f?.[1], s?.[1]]) if (x) expect(Number(x)).toBeGreaterThanOrEqual(16); }
});

test('readout text on a phone is large enough to read', () => {
  const base = /:root \{([^}]*--t-clock[^}]*)\}/.exec(css)![1]!;
  const px = (block: string, name: string): number => Number(new RegExp(`--${name}:\\s*(\\d+)px`).exec(block)?.[1]);
  expect(px(base, 't-label')).toBeGreaterThanOrEqual(12);  // Sunrise, Moonrise ...
  expect(px(base, 't-place')).toBeGreaterThanOrEqual(18);  // place and weather
  expect(px(base, 't-prose')).toBeGreaterThanOrEqual(18);  // moon phase
  for (const m of css.matchAll(/--t-label:\s*(\d+)px/g)) expect(Number(m[1])).toBeGreaterThanOrEqual(12); // short and sideways screens too
});

test('a drag on the sky is ours, and the phase line\'s alternatives share one box so nothing moves', () => {
  expect(rule(css, '#sky')).toMatch(/touch-action:\s*pan-y pinch-zoom/); // sideways is ours; zooming stays the browser's
  expect(rule(css, '.phase-wrap > :not(.tip)')).toMatch(/grid-area:\s*1\s*\/\s*1/);
});

test('on a screen turned sideways the tooltip scrolls instead of running off the top', () => {
  expect(css).toMatch(/@media \(max-height: 520px\) \{ \.tip \{[^}]*max-height:\s*66vh;[^}]*overflow-y:\s*auto/);
});

test('ambient mode hides the grid and moon line, keeps the date, and its night shade never takes a tap', () => {
  expect(css).toMatch(/:root\[data-ambient\] \.times[^{]*\{[^}]*display:\s*none/);
  expect(css).toMatch(/:root\[data-ambient\] \.phase,[^{]*\{[^}]*display:\s*none/);
  expect(css).toMatch(/:root\[data-ambient\] \.date \{[^}]*display:\s*block/);
  expect(rule(css, '#night')).toMatch(/pointer-events:\s*none/);
  expect(css).toMatch(/:root\[data-ambient\] \.cog:focus-visible[^{]*\{[^}]*opacity:\s*1/);
});

test('the sideways panel stops being a scroll box while suggestions show, so they still overlay the page', () => {
  expect(css).toMatch(/\.panel:has\(\.list:not\(\[hidden\]\)\)\s*\{[^}]*overflow:\s*visible/);
});

test('in ambient mode nothing is shown in the ordinary layout first', () => {
  const html = readFileSync(new URL('../../index.html', import.meta.url), 'utf8'), head = html.slice(0, html.indexOf('</head>'));
  expect(head).toMatch(/<script>[^<]*daylight\.ambient[^<]*data-ambient[^<]*<\/script>/);
  expect(css).toMatch(/:root\[data-ambient\]:not\(\[data-sized\]\) \.readout\s*\{[^}]*visibility:\s*hidden/);
});

test('the readout hands sideways drags to the page and keeps pinch-zoom; the place dots live inside the place line without growing it', () => {
  expect(css).toMatch(/\.readout \{[^}]*touch-action:\s*pan-y pinch-zoom/); expect(css).toMatch(/\.readout \{[^}]*user-select:\s*none/);
  expect(rule(css, '.place')).toMatch(/position:\s*relative/); expect(rule(css, '.dots')).toMatch(/position:\s*absolute/);
});

test('the settings panel scrolls when it is taller than the screen, but never while suggestions must overlay the page', () => {
  expect(css).toMatch(/\.panel \{[^}]*max-height:\s*calc\(var\(--vh\) - 76px\)[^}]*overflow-y:\s*auto/);
});

test('the scrubbing hint is a panel in the sky: it takes no space, never a tap, reads in the panel colours, and shows the keys only with a mouse', () => {
  const r = rule(css, '.scrub-hint');
  expect(r).toMatch(/position:\s*fixed/); expect(r).toMatch(/pointer-events:\s*none/); expect(r).toMatch(/background:\s*var\(--panel-solid\)/); expect(r).toMatch(/color:\s*var\(--panel-fg\)/);
  expect(css).toMatch(/:root\[data-hint\] \.scrub-hint\s*\{[^}]*visibility:\s*visible/);
  expect(css).toMatch(/@media \(pointer: coarse\) \{ \.hint-keys \{ display: none/);
  expect(css).not.toMatch(/\.phase-wrap\[data-hint\]/); // it no longer takes the moon line's place
});
