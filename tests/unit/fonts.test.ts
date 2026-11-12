import { describe, expect, it, vi } from 'vitest';

// Vite resolves `?url` imports to fingerprinted paths; in tests each becomes its own name.
vi.mock('@fontsource-variable/fraunces/files/fraunces-latin-opsz-normal.woff2?url', () => ({
  default: '/f-roman.woff2',
}));
vi.mock('@fontsource-variable/fraunces/files/fraunces-latin-opsz-italic.woff2?url', () => ({
  default: '/f-italic.woff2',
}));

const { fallbackOverrides, fallbacks, fontFaceCss, preloadFonts } = await import('../../src/styles/fonts');

describe('fonts', () => {
  it('preloads only the roman display face (the italic loads on demand)', () => {
    expect(preloadFonts).toEqual(['/f-roman.woff2']);
  });

  it('computes fallback overrides with the size-adjust formula', () => {
    const font = { ascent: 1000, descent: -250, lineGap: 0, unitsPerEm: 1000, xWidthAvg: 500 };
    const system = { ascent: 900, descent: -200, lineGap: 0, unitsPerEm: 1000, xWidthAvg: 400 };
    expect(fallbackOverrides({ font, system })).toEqual({
      sizeAdjust: '125.00%',
      ascentOverride: '80.00%',
      descentOverride: '20.00%',
      lineGapOverride: '0.00%',
    });
    expect(fallbackOverrides({ font, system, widthCorrection: 0.8 }).sizeAdjust).toBe('100.00%');
  });

  it('emits a local() fallback face per family, named as in the token font stacks', () => {
    expect(fallbacks.map((f) => f.family)).toEqual([
      'Fraunces Fallback',
      'IBM Plex Sans Fallback',
      'JetBrains Mono Fallback',
    ]);
    for (const f of fallbacks) {
      expect(fontFaceCss).toContain(`font-family:'${f.family}';src:local('${f.local[0]}')`);
    }
    expect(fontFaceCss).toMatch(/size-adjust:\d+\.\d{2}%;ascent-override:/);
  });
});
