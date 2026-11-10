// Generates public/favicon.ico (32px PNG-in-ICO placeholder; Task 11's encoder replaces it)
// and public/apple-touch-icon.png (180px) from the mark in public/favicon.svg.
// Usage: node scripts/make-favicons.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { Resvg } from '@resvg/resvg-js';

const pub = (f) => fileURLToPath(new URL(`../public/${f}`, import.meta.url));

const source = readFileSync(pub('favicon.svg'), 'utf8');
const markPath = source.match(/class="m" d="([^"]+)"/)?.[1];
const glyphPath = source.match(/class="t" d="([^"]+)"/)?.[1];
if (!markPath || !glyphPath) throw new Error('favicon.svg: mark or glyph path not found');

const ACCENT = '#E4572E';
const PAPER = '#F4EFE6';

/** The bare mark (transparent outside the cut-corner square). */
const markSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><path fill="${ACCENT}" d="${markPath}"/><path fill="${PAPER}" d="${glyphPath}"/></svg>`;

/** iOS ignores transparency, so the touch icon sits on paper with breathing room. */
const touchSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect width="32" height="32" fill="${PAPER}"/><g transform="translate(5 5) scale(0.6875)"><path fill="${ACCENT}" d="${markPath}"/><path fill="${PAPER}" d="${glyphPath}"/></g></svg>`;

const render = (svg, size) =>
  new Resvg(svg, { fitTo: { mode: 'width', value: size }, shapeRendering: 2 }).render().asPng();

/** Wrap a single PNG in an ICO container (PNG-in-ICO, supported since Windows Vista). */
function pngToIco(png, size) {
  const header = Buffer.alloc(6);
  header.writeUInt16LE(0, 0); // reserved
  header.writeUInt16LE(1, 2); // type: icon
  header.writeUInt16LE(1, 4); // image count
  const entry = Buffer.alloc(16);
  entry.writeUInt8(size >= 256 ? 0 : size, 0); // width
  entry.writeUInt8(size >= 256 ? 0 : size, 1); // height
  entry.writeUInt8(0, 2); // palette
  entry.writeUInt8(0, 3); // reserved
  entry.writeUInt16LE(1, 4); // color planes
  entry.writeUInt16LE(32, 6); // bits per pixel
  entry.writeUInt32LE(png.length, 8); // data size
  entry.writeUInt32LE(6 + 16, 12); // data offset
  return Buffer.concat([header, entry, png]);
}

writeFileSync(pub('favicon.ico'), pngToIco(render(markSvg, 32), 32));
writeFileSync(pub('apple-touch-icon.png'), render(touchSvg, 180));
console.log('wrote public/favicon.ico and public/apple-touch-icon.png');
