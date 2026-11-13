import { describe, expect, it } from 'vitest';
import { ogCardTree } from '../../../src/lib/og/card';
import { renderOgPng } from '../../../src/lib/og/render';

describe('renderOgPng', () => {
  it('renders a card to a 1200×630 PNG', async () => {
    const png = await renderOgPng(ogCardTree({ kicker: 'Image Converters / 001', title: 'SVG to PNG', theme: 'light' }));
    expect([...png.subarray(0, 8)]).toEqual([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    const view = new DataView(png.buffer, png.byteOffset, png.byteLength);
    // IHDR: width at byte 16, height at byte 20 (big-endian).
    expect(view.getUint32(16)).toBe(1200);
    expect(view.getUint32(20)).toBe(630);
  }, 30_000);
});
