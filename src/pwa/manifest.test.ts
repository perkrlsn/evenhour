import { readFileSync } from 'node:fs';
import { inflateSync } from 'node:zlib';
import { describe, expect, test } from 'vitest';
import { decodeSize } from '../../scripts/png.ts';

const root = new URL('../../', import.meta.url), read = (p: string): string => readFileSync(new URL(p, root), 'utf8');
const manifest = JSON.parse(read('public/manifest.webmanifest')) as { name: string; short_name: string; display: string; start_url: string; scope: string; theme_color: string; background_color: string; icons: { src: string; sizes: string; type: string; purpose?: string }[] };
const html = read('index.html'), css = read('src/style.css');

describe('web app manifest', () => {
  test('names the app, opens standalone, and works under any base path', () => {
    expect(manifest).toMatchObject({ name: 'Evenhour', short_name: 'Evenhour', display: 'standalone', start_url: './', scope: './', theme_color: '#1b2250', background_color: '#1b2250' });
  });
  test('has 192 and 512 icons, and a 512 maskable one', () => {
    const has = (size: string, purpose: string) => manifest.icons.some(i => i.sizes === size && (i.purpose ?? 'any') === purpose);
    expect(has('192x192', 'any')).toBe(true); expect(has('512x512', 'any')).toBe(true); expect(has('512x512', 'maskable')).toBe(true);
  });
  test('every icon file exists, is a PNG, and is the size it declares', () => {
    for (const i of manifest.icons) { const png = new Uint8Array(readFileSync(new URL(`public/${i.src.replace(/^\.\//, '')}`, root))); const { width, height } = decodeSize(png); expect(`${width}x${height}`).toBe(i.sizes); expect(i.type).toBe('image/png'); }
  });
});

/** The pixels of a PNG made by our own writer (8-bit RGBA, filter 0 on every row). */
function rgbaOf(png: Uint8Array): { width: number; height: number; data: Uint8Array } {
  const { width, height } = decodeSize(png); let off = 8; const idat: Uint8Array[] = [];
  while (off < png.length) { const len = new DataView(png.buffer, png.byteOffset + off).getUint32(0); if (String.fromCharCode(...png.slice(off + 4, off + 8)) === 'IDAT') idat.push(png.slice(off + 8, off + 8 + len)); off += 12 + len; }
  const raw = inflateSync(Buffer.concat(idat)), data = new Uint8Array(width * height * 4);
  for (let y = 0; y < height; y++) data.set(raw.subarray(y * (1 + width * 4) + 1, (y + 1) * (1 + width * 4)), y * width * 4);
  return { width, height, data };
}

describe('install icons are full squares that fit a phone', () => {
  test('every icon is opaque edge to edge (no transparent corners that a phone would turn black or white) and its corner is the app colour', () => {
    for (const i of manifest.icons) {
      const { data } = rgbaOf(new Uint8Array(readFileSync(new URL(`public/${i.src.replace(/^\.\//, '')}`, root))));
      for (let k = 3; k < data.length; k += 4) if (data[k] !== 255) throw new Error(`${i.src} has a transparent pixel`);
      expect(Array.from(data.slice(0, 3))).toEqual([0x1b, 0x22, 0x50]);
    }
    const touch = rgbaOf(new Uint8Array(readFileSync(new URL('public/apple-touch-icon.png', root))));
    for (let k = 3; k < touch.data.length; k += 4) expect(touch.data[k]).toBe(255);
  });
});

describe('index.html and the stylesheet for an installed app', () => {
  test('links the manifest and the touch icon, and has the iOS standalone tags', () => {
    expect(html).toContain('rel="manifest" href="/manifest.webmanifest"'); expect(html).toContain('rel="apple-touch-icon" href="/apple-touch-icon.png"');
    expect(html).toContain('name="apple-mobile-web-app-capable" content="yes"'); expect(html).toContain('name="mobile-web-app-capable" content="yes"');
    expect(html).toContain('name="apple-mobile-web-app-title" content="Evenhour"'); expect(html).toContain('name="apple-mobile-web-app-status-bar-style" content="black-translucent"');
  });
  test('the viewport covers the notch and lets the keyboard overlay the page instead of resizing it', () => {
    const viewport = /<meta name="viewport" content="([^"]*)"/.exec(html)![1]!;
    expect(viewport).toContain('viewport-fit=cover'); expect(viewport).toContain('interactive-widget=resizes-visual');
  });
  test('there is a dark page background before any script runs (no white flash on launch)', () => { expect(css).toMatch(/html\s*\{[^}]*background:\s*#1b2250/); });
  test('the readout clears the home indicator', () => { expect(css).toContain('safe-area-inset-bottom'); });
});

describe('the installed app fills the whole screen', () => {
  test('in standalone mode the page height is the large viewport (100lvh), otherwise 100%', () => {
    expect(css).toMatch(/:root\s*\{[^}]*--vh:\s*100%/); expect(css).toMatch(/@media \(display-mode: standalone\)\s*\{\s*:root\s*\{[^}]*--vh:\s*100lvh/);
  });
  test('the sky canvas is as tall as that, and the readout is placed from it, so a short reported window leaves no blank strip', () => {
    expect(css).toMatch(/#sky\s*\{[^}]*height:\s*var\(--vh\)/); expect(css).toMatch(/\.readout\s*\{[^}]*top:\s*calc\(var\(--hf\) \* var\(--vh\)/);
    expect(html).toContain('id="vh-probe"'); expect(css).toMatch(/#vh-probe\s*\{[^}]*height:\s*var\(--vh\)/);
  });
});
