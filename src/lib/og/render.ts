/**
 * Build-time OG rendering: satori lays the card out as SVG, resvg rasterizes
 * it to PNG. Only the static /og/[slug].png endpoint imports this module.
 *
 * Fonts come from the Fontsource packages in node_modules as `.woff`, since
 * satori reads neither WOFF2 nor variable fonts. That is why Fraunces comes
 * from the static `@fontsource/fraunces` package (a devDependency), while the
 * site itself serves the variable WOFF2 from `@fontsource-variable/fraunces`.
 *
 * resvg: `@resvg/resvg-js` (prebuilt native binaries, already used by
 * scripts/make-favicons.mjs). package-lock.json carries its optional
 * per-platform packages, including linux-x64-gnu for Cloudflare Pages.
 */
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { Resvg } from '@resvg/resvg-js';
import satori from 'satori';
import { OG_HEIGHT, OG_WIDTH, type OgElement } from './card';

type Weight = 400 | 600 | 700;
type SatoriFont = { name: string; data: Buffer; weight: Weight; style: 'normal' | 'italic' };

const FONT_FILES: [name: string, file: string, weight: Weight, style: 'normal' | 'italic'][] = [
  ['Fraunces', '@fontsource/fraunces/files/fraunces-latin-700-normal.woff', 700, 'normal'],
  ['Fraunces', '@fontsource/fraunces/files/fraunces-latin-700-italic.woff', 700, 'italic'],
  ['IBM Plex Sans', '@fontsource/ibm-plex-sans/files/ibm-plex-sans-latin-400-normal.woff', 400, 'normal'],
  ['JetBrains Mono', '@fontsource/jetbrains-mono/files/jetbrains-mono-latin-400-normal.woff', 400, 'normal'],
  ['JetBrains Mono', '@fontsource/jetbrains-mono/files/jetbrains-mono-latin-600-normal.woff', 600, 'normal'],
];

let fonts: SatoriFont[] | undefined;

/** Resolved from the project root: the bundled endpoint no longer sits next to its source. */
function loadFonts(): SatoriFont[] {
  if (fonts) return fonts;
  const require = createRequire(join(process.cwd(), 'package.json'));
  fonts = FONT_FILES.map(([name, file, weight, style]) => ({
    name,
    data: readFileSync(require.resolve(file)),
    weight,
    style,
  }));
  return fonts;
}

export async function renderOgPng(tree: OgElement): Promise<Uint8Array<ArrayBuffer>> {
  // satori accepts plain { type, props } trees; its types expect a ReactNode.
  const svg = await satori(tree as unknown as Parameters<typeof satori>[0], {
    width: OG_WIDTH,
    height: OG_HEIGHT,
    fonts: loadFonts(),
  });
  const png = new Resvg(svg, { fitTo: { mode: 'width', value: OG_WIDTH } }).render().asPng();
  return new Uint8Array(png);
}
