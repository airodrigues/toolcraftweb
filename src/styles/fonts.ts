/*
 * Self-hosted fonts (Fontsource, Latin subset only, WOFF2, font-display: swap).
 * Imported with `?url` so Vite fingerprints the files and the exact same URLs
 * can be used for both the @font-face rules and the <link rel="preload"> tag.
 *
 * Each family also gets a metric-matched fallback face built from a local
 * system font ("Fraunces Fallback" from Georgia, …). It sits second in the
 * font stacks (tokens.css), so text set in the fallback already takes the
 * web font's width and line height, and the swap does not reflow the page
 * (CLS). Overrides follow the Next.js/fontaine formula from the fonts'
 * published metrics (@capsizecss/metrics; xWidthAvg = average character
 * width weighted for English text):
 *   size-adjust     = (font.xWidthAvg / font.unitsPerEm) / (fallback.xWidthAvg / fallback.unitsPerEm)
 *   ascent-override = font.ascent / font.unitsPerEm / size-adjust   (same for descent and line gap)
 */
import frauncesRoman from '@fontsource-variable/fraunces/files/fraunces-latin-opsz-normal.woff2?url';
import frauncesItalic from '@fontsource-variable/fraunces/files/fraunces-latin-opsz-italic.woff2?url';
import plex400 from '@fontsource/ibm-plex-sans/files/ibm-plex-sans-latin-400-normal.woff2?url';
import plex500 from '@fontsource/ibm-plex-sans/files/ibm-plex-sans-latin-500-normal.woff2?url';
import mono400 from '@fontsource/jetbrains-mono/files/jetbrains-mono-latin-400-normal.woff2?url';
import mono600 from '@fontsource/jetbrains-mono/files/jetbrains-mono-latin-600-normal.woff2?url';

const LATIN =
  'U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+0304,U+0308,U+0329,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD';

interface Face {
  family: string;
  src: string;
  weight: string;
  style: 'normal' | 'italic';
}

const faces: Face[] = [
  { family: 'Fraunces', src: frauncesRoman, weight: '100 900', style: 'normal' },
  { family: 'Fraunces', src: frauncesItalic, weight: '100 900', style: 'italic' },
  { family: 'IBM Plex Sans', src: plex400, weight: '400', style: 'normal' },
  { family: 'IBM Plex Sans', src: plex500, weight: '500', style: 'normal' },
  { family: 'JetBrains Mono', src: mono400, weight: '400', style: 'normal' },
  { family: 'JetBrains Mono', src: mono600, weight: '600', style: 'normal' },
];

/** Font metrics in font units (from @capsizecss/metrics). */
interface Metrics {
  ascent: number;
  descent: number;
  lineGap: number;
  unitsPerEm: number;
  xWidthAvg: number;
}

interface Fallback {
  family: string;
  local: string[];
  font: Metrics;
  system: Metrics;
  /**
   * Extra width factor from measuring real pages, applied on top of the
   * formula's size-adjust. Default 1.
   */
  widthCorrection?: number;
}

const GEORGIA: Metrics = { ascent: 1878, descent: -449, lineGap: 0, unitsPerEm: 2048, xWidthAvg: 913 };
const ARIAL: Metrics = { ascent: 1854, descent: -434, lineGap: 67, unitsPerEm: 2048, xWidthAvg: 913 };
const COURIER_NEW: Metrics = { ascent: 1705, descent: -615, lineGap: 0, unitsPerEm: 2048, xWidthAvg: 1229 };

export const fallbacks: Fallback[] = [
  {
    family: 'Fraunces Fallback',
    local: ['Georgia'],
    font: { ascent: 1956, descent: -510, lineGap: 0, unitsPerEm: 2000, xWidthAvg: 938 },
    system: GEORGIA,
    // Headings are bold at a large optical size, and the fallback is Georgia
    // regular with synthetic bold. Measured in Chromium on the four tool pages
    // (h1 and h2, 390 px and 1366 px wide), the formula alone left the
    // fallback text about 4% narrower than Fraunces.
    widthCorrection: 1.04,
  },
  {
    family: 'IBM Plex Sans Fallback',
    local: ['Arial', 'ArialMT'],
    font: { ascent: 1025, descent: -275, lineGap: 0, unitsPerEm: 1000, xWidthAvg: 451 },
    system: ARIAL,
  },
  {
    family: 'JetBrains Mono Fallback',
    local: ['Courier New', 'CourierNewPSMT'],
    font: { ascent: 1020, descent: -300, lineGap: 0, unitsPerEm: 1000, xWidthAvg: 600 },
    system: COURIER_NEW,
  },
];

const pct = (n: number) => `${(n * 100).toFixed(2)}%`;

/** The override descriptors for one fallback face. */
export function fallbackOverrides(f: Pick<Fallback, 'font' | 'system' | 'widthCorrection'>) {
  const sizeAdjust =
    (f.font.xWidthAvg / f.font.unitsPerEm / (f.system.xWidthAvg / f.system.unitsPerEm)) * (f.widthCorrection ?? 1);
  return {
    sizeAdjust: pct(sizeAdjust),
    ascentOverride: pct(f.font.ascent / f.font.unitsPerEm / sizeAdjust),
    descentOverride: pct(Math.abs(f.font.descent) / f.font.unitsPerEm / sizeAdjust),
    lineGapOverride: pct(f.font.lineGap / f.font.unitsPerEm / sizeAdjust),
  };
}

const webFaces = faces.map(
  (f) =>
    `@font-face{font-family:'${f.family}';font-style:${f.style};font-display:swap;font-weight:${f.weight};` +
    `src:url(${f.src}) format('woff2');unicode-range:${LATIN}}`,
);

const fallbackFaces = fallbacks.map((f) => {
  const o = fallbackOverrides(f);
  const src = f.local.map((name) => `local('${name}')`).join(',');
  return (
    `@font-face{font-family:'${f.family}';src:${src};size-adjust:${o.sizeAdjust};` +
    `ascent-override:${o.ascentOverride};descent-override:${o.descentOverride};line-gap-override:${o.lineGapOverride}}`
  );
});

export const fontFaceCss = [...webFaces, ...fallbackFaces].join('\n');

/**
 * Preloaded on every page: only the roman display face, which sets the H1
 * (the usual LCP element) and the wordmark. The italic only draws "Craft" in
 * the logo, so it loads on demand; body and mono faces are discovered from
 * the inlined @font-face rules as soon as text needs them.
 */
export const preloadFonts: string[] = [frauncesRoman];
