import { describe, expect, it } from 'vitest';
import {
  DEFAULT_ICO_SIZES,
  ICO_SIZES,
  encodeIco,
  fitSquare,
  halvingSteps,
  upscaleWarning,
} from '../../../../src/engines/image/ico';

const view = (b: Uint8Array) => new DataView(b.buffer, b.byteOffset, b.byteLength);

describe('encodeIco', () => {
  const ico = encodeIco([
    { size: 16, png: new Uint8Array([1, 2, 3]) },
    { size: 256, png: new Uint8Array([4, 5]) },
  ]);

  it('is ICONDIR + one 16-byte entry per image + the payloads', () => {
    expect(ico.length).toBe(6 + 32 + 5);
  });

  it('writes the ICONDIR header: reserved 0, type 1, count 2', () => {
    expect([...ico.subarray(0, 6)]).toEqual([0x00, 0x00, 0x01, 0x00, 0x02, 0x00]);
  });

  it('writes width and height, with 256 stored as 0', () => {
    expect(ico[6]).toBe(16); // entry 1 width
    expect(ico[7]).toBe(16); // entry 1 height
    expect(ico[22]).toBe(0); // entry 2 width
    expect(ico[23]).toBe(0); // entry 2 height
  });

  it('writes colorCount 0, reserved 0, planes 1 and bitCount 32 in each entry', () => {
    for (const at of [6, 22]) {
      expect(ico[at + 2]).toBe(0);
      expect(ico[at + 3]).toBe(0);
      expect(view(ico).getUint16(at + 4, true)).toBe(1);
      expect(view(ico).getUint16(at + 6, true)).toBe(32);
    }
  });

  it('writes bytesInRes and imageOffset as little-endian uint32', () => {
    expect(view(ico).getUint32(14, true)).toBe(3); // entry 1 bytesInRes
    expect(view(ico).getUint32(18, true)).toBe(38); // entry 1 offset
    expect(view(ico).getUint32(30, true)).toBe(2); // entry 2 bytesInRes
    expect(view(ico).getUint32(34, true)).toBe(41); // entry 2 offset
  });

  it('appends the payloads in input order', () => {
    expect([...ico.subarray(38)]).toEqual([1, 2, 3, 4, 5]);
  });

  it('throws RangeError on an empty list', () => {
    expect(() => encodeIco([])).toThrow(RangeError);
  });

  it('throws RangeError on a size outside 1..256', () => {
    expect(() => encodeIco([{ size: 300, png: new Uint8Array([1]) }])).toThrow(RangeError);
    expect(() => encodeIco([{ size: 0, png: new Uint8Array([1]) }])).toThrow(RangeError);
    expect(() => encodeIco([{ size: 16.5, png: new Uint8Array([1]) }])).toThrow(RangeError);
  });

  it('accepts sizes 1 and 256 at the edges', () => {
    const one = encodeIco([{ size: 1, png: new Uint8Array([9]) }]);
    expect(one[6]).toBe(1);
    expect(one.length).toBe(6 + 16 + 1);
  });
});

describe('ICO sizes', () => {
  it('offers 16, 32, 48, 64, 128 and 256 px', () => {
    expect([...ICO_SIZES]).toEqual([16, 32, 48, 64, 128, 256]);
  });

  it('checks 16, 32 and 48 by default', () => {
    expect([...DEFAULT_ICO_SIZES]).toEqual([16, 32, 48]);
  });
});

describe('fitSquare', () => {
  it('fills the square for a square source', () => {
    expect(fitSquare(64, 64, 16)).toEqual({ x: 0, y: 0, width: 16, height: 16 });
  });

  it('centres a wide source vertically, keeping its ratio', () => {
    expect(fitSquare(200, 100, 32)).toEqual({ x: 0, y: 8, width: 32, height: 16 });
  });

  it('centres a tall source horizontally', () => {
    expect(fitSquare(100, 300, 48)).toEqual({ x: 16, y: 0, width: 16, height: 48 });
  });

  it('never draws a side smaller than 1 px', () => {
    const r = fitSquare(1000, 1, 16);
    expect(r.height).toBe(1);
    expect(r.width).toBe(16);
  });
});

describe('halvingSteps', () => {
  it('needs no step when the target is at least half the source', () => {
    expect(halvingSteps(64, 32)).toEqual([]);
    expect(halvingSteps(16, 128)).toEqual([]);
  });

  it('halves until the next step would go below twice the target', () => {
    expect(halvingSteps(1024, 16)).toEqual([512, 256, 128, 64, 32]);
    expect(halvingSteps(100, 16)).toEqual([50]);
  });
});

describe('upscaleWarning', () => {
  it('uses the brief wording when the image is smaller than the largest size', () => {
    expect(upscaleWarning(64, 64, [16, 32, 64, 128])).toBe(
      'Your image is 64×64 — sizes above that will be upscaled.',
    );
  });

  it('is null when every selected size fits inside the image', () => {
    expect(upscaleWarning(64, 64, [16, 32, 64])).toBeNull();
    expect(upscaleWarning(512, 512, [...ICO_SIZES])).toBeNull();
  });

  it('compares against the longer side for a non-square image', () => {
    expect(upscaleWarning(100, 50, [64])).toBeNull();
    expect(upscaleWarning(100, 50, [128])).toBe('Your image is 100×50 — sizes above that will be upscaled.');
  });

  it('is null with no sizes', () => {
    expect(upscaleWarning(8, 8, [])).toBeNull();
  });
});
