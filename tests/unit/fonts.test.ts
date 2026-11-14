import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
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
      'Fraunces Fallback Times',
      'Fraunces Fallback Noto',
      'IBM Plex Sans Fallback',
      'JetBrains Mono Fallback',
    ]);
    for (const f of fallbacks) {
      expect(fontFaceCss).toContain(`font-family:'${f.family}';src:local('${f.local[0]}')`);
    }
    expect(fontFaceCss).toMatch(/size-adjust:\d+\.\d{2}%;ascent-override:/);
  });

  // Ubuntu (CI) and Android have neither Georgia, Arial nor Courier New. An unmatched
  // local() face is skipped, the text falls to an uncorrected system font, and the
  // swap reflows the page (CLS 0.095 on /json-to-csv/ in Linux Lighthouse).
  it('covers the Linux and Android system fonts in the local() lists', () => {
    const local = (family: string) => fallbacks.find((f) => f.family === family)?.local ?? [];
    expect(local('IBM Plex Sans Fallback')).toEqual(expect.arrayContaining(['Liberation Sans', 'Arimo', 'Roboto']));
    expect(local('JetBrains Mono Fallback')).toEqual(
      expect.arrayContaining(['Liberation Mono', 'Cousine', 'DejaVu Sans Mono', 'Droid Sans Mono']),
    );
    expect(local('Fraunces Fallback Times')).toEqual(expect.arrayContaining(['Liberation Serif', 'Tinos']));
    expect(local('Fraunces Fallback Noto')).toEqual(expect.arrayContaining(['Noto Serif']));
  });

  it('lists every fallback face in the token font stacks, right after its web font', () => {
    const tokens = readFileSync(resolve(__dirname, '../../src/styles/tokens.css'), 'utf8');
    const stack = (name: string) => tokens.match(new RegExp(`--font-${name}:([^;]+);`))?.[1].replace(/\s+/g, ' ') ?? '';
    expect(stack('display')).toContain(
      "'Fraunces', 'Fraunces Fallback', 'Fraunces Fallback Times', 'Fraunces Fallback Noto',",
    );
    expect(stack('body')).toContain("'IBM Plex Sans', 'IBM Plex Sans Fallback',");
    expect(stack('mono')).toContain("'JetBrains Mono', 'JetBrains Mono Fallback',");
  });
});
