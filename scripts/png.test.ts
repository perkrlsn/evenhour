import { inflateSync } from 'node:zlib';
import { describe, expect, test } from 'vitest';
import { decodeSize, encodePng } from './png.ts';

describe('encodePng', () => {
  const px = new Uint8Array([255, 0, 0, 255, 0, 255, 0, 255, 0, 0, 255, 255, 1, 2, 3, 0]); // 2x2: red green / blue transparent
  const png = encodePng(2, 2, px);
  test('starts with the PNG signature and reads back its size', () => {
    expect(Array.from(png.slice(0, 8))).toEqual([137, 80, 78, 71, 13, 10, 26, 10]); expect(decodeSize(png)).toEqual({ width: 2, height: 2 });
  });
  test('ends with an IEND chunk with the well-known CRC', () => { expect(Array.from(png.slice(-8))).toEqual([0x49, 0x45, 0x4e, 0x44, 0xae, 0x42, 0x60, 0x82]); });
  test('the image data inflates to the rows, each starting with filter byte 0', () => {
    let off = 8, idat: Uint8Array | null = null;
    while (off < png.length) { const len = new DataView(png.buffer, png.byteOffset + off).getUint32(0), type = String.fromCharCode(...png.slice(off + 4, off + 8)); if (type === 'IDAT') idat = png.slice(off + 8, off + 8 + len); off += 12 + len; }
    expect(Array.from(inflateSync(idat!))).toEqual([0, 255, 0, 0, 255, 0, 255, 0, 255, 0, 0, 0, 255, 255, 1, 2, 3, 0]);
  });
  test('refuses pixel data of the wrong length', () => { expect(() => encodePng(2, 2, new Uint8Array(3))).toThrow(); });
});

test('decodeSize rejects something that is not a PNG', () => { expect(() => decodeSize(new Uint8Array(40))).toThrow(); });
