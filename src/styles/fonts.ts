/*
 * Self-hosted fonts (Fontsource, Latin subset only, WOFF2, font-display: swap).
 * Imported with `?url` so Vite fingerprints the files and the exact same URLs
 * can be used for both the @font-face rules and the <link rel="preload"> tags.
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

export const fontFaceCss = faces
  .map(
    (f) =>
      `@font-face{font-family:'${f.family}';font-style:${f.style};font-display:swap;font-weight:${f.weight};` +
      `src:url(${f.src}) format('woff2');unicode-range:${LATIN}}`,
  )
  .join('\n');

/** Display font files preloaded on every page (header wordmark + H1 use both). */
export const preloadFonts: string[] = [frauncesRoman, frauncesItalic];
