// @vitest-environment jsdom
/**
 * The SVG to PNG page shows an example, a size table and numeric limits. They
 * must be what the engine produces, so a behaviour change cannot leave stale
 * copy. (Text: ../text/examples.test.ts; data: ../data/examples.test.ts; CSS: ../css/examples.test.ts.)
 */
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import pngToIco from '../../../../src/data/tools/png-to-ico';
import tool from '../../../../src/data/tools/svg-to-png';
import svgToIco from '../../../../src/data/tools/svg-to-ico';
import { LARGE_FILE_BYTES } from '../../../../src/engines/image/filename';
import { DEFAULT_ICO_SIZES, ICO_SIZES, encodeIco, upscaleWarning } from '../../../../src/engines/image/ico';
import {
  FALLBACK_SIZE,
  MAX_OUTPUT_PIXELS,
  MAX_OUTPUT_SIDE,
  readSvgSize,
  scaleSize,
} from '../../../../src/engines/image/svg-meta';

const SOURCE_LABEL = { attributes: 'width / height', viewBox: 'viewBox', fallback: 'fallback' } as const;
const fmt = (n: number) => n.toLocaleString('en-US');

function sizeOf(svg: string) {
  const r = readSvgSize(svg);
  if (!r.ok) throw new Error(r.error.message);
  return r.value;
}

describe('svg-to-png page', () => {
  it('example: the viewBox SVG at 2× gives the stated PNG size', () => {
    const { example } = tool.content;
    expect(example?.inputLabel).toBe('SVG at 2×');
    const svg = example!.input.replace('…', '');
    const out = scaleSize(sizeOf(svg), 2);
    expect(example?.output).toBe(`${out.width} × ${out.height} px`);
  });

  it('size table: each row is what readSvgSize returns', () => {
    const rows = tool.content.table!.rows;
    expect(rows.length).toBeGreaterThan(0);
    for (const [attrs, size, source] of rows) {
      const markup = attrs!.startsWith('(') ? '' : attrs!;
      const r = sizeOf(`<svg xmlns="http://www.w3.org/2000/svg" ${markup}></svg>`);
      const at1 = scaleSize(r, 1);
      expect(size, attrs).toBe(`${at1.width} × ${at1.height} px`);
      expect(source, attrs).toBe(SOURCE_LABEL[r.source]);
    }
  });

  it('the stated limits match the engine', () => {
    const copy = [tool.content.details, ...tool.content.faqs.map((f) => f.a)].join('\n');
    expect(copy).toContain(`${fmt(MAX_OUTPUT_SIDE)} px on a side`);
    expect(copy).toContain(`${Math.round(MAX_OUTPUT_PIXELS / 1e6)} megapixels`);
    expect(copy).toContain(`${FALLBACK_SIZE} × ${FALLBACK_SIZE} px`);
    expect(copy).toContain(`${LARGE_FILE_BYTES / 1024 / 1024} MB`);
  });
});

describe('svg-to-ico and png-to-ico pages', () => {
  const list = (sizes: readonly number[]) =>
    sizes.length === 1 ? `${sizes[0]}` : `${sizes.slice(0, -1).join(', ')} and ${sizes.at(-1)}`;
  const hex = (bytes: Uint8Array) =>
    [...bytes].map((b) => b.toString(16).toUpperCase().padStart(2, '0')).join(' ');
  const copyOf = (t: typeof svgToIco) =>
    [t.seo.metaDescription, t.content.details, ...t.content.howTo, ...t.content.faqs.map((f) => f.a)].join('\n');

  it('svg-to-ico example: the default sizes give the stated ICO header', () => {
    const { example } = svgToIco.content;
    expect(example?.input).toBe(`${list(DEFAULT_ICO_SIZES)} px`);
    const ico = encodeIco(DEFAULT_ICO_SIZES.map((size) => ({ size, png: new Uint8Array([0]) })));
    expect(example?.output).toBe(hex(ico.subarray(0, 6)));
  });

  it('png-to-ico example: the stated warning is what the engine says for a 64 × 64 image', () => {
    const { example } = pngToIco.content;
    const sizes = [16, 32, 64, 128];
    expect(example?.inputLabel).toBe(`A 64 × 64 px PNG, sizes ${list(sizes)} px`);
    expect(example?.output).toBe(upscaleWarning(64, 64, sizes));
  });

  it('the sizes and defaults named in the copy match the engine', () => {
    const all = `${ICO_SIZES.slice(0, -1).join(', ')} or ${ICO_SIZES.at(-1)} px`;
    expect(svgToIco.seo.metaDescription).toContain(all);
    expect(pngToIco.seo.metaDescription).toContain(`from ${ICO_SIZES[0]} to ${ICO_SIZES.at(-1)} px`);
    for (const t of [svgToIco, pngToIco]) {
      expect(t.content.howTo.join(' ')).toContain(`${list(DEFAULT_ICO_SIZES)} px`);
      expect(copyOf(t)).toContain(`${ICO_SIZES.at(-1)} × ${ICO_SIZES.at(-1)} px`);
      expect(copyOf(t)).toContain(`${LARGE_FILE_BYTES / 1024 / 1024} MB`);
    }
    expect(copyOf(svgToIco)).toContain(`${FALLBACK_SIZE} × ${FALLBACK_SIZE} px`);
    expect(copyOf(pngToIco)).toContain(`${fmt(MAX_OUTPUT_SIDE)} px on a side`);
    expect(copyOf(pngToIco)).toContain(`${Math.round(MAX_OUTPUT_PIXELS / 1e6)} megapixels`);
  });

  it('png-to-ico names the formats the dropzone accepts, and only those', () => {
    const widget = readFileSync(resolve(dirname(fileURLToPath(import.meta.url)), '../../../../src/widgets/Ico.astro'), 'utf8');
    const raster = /accept="(\.png[^"]*)"/.exec(widget)?.[1];
    expect(raster).toBe('.png,.jpg,.jpeg,.webp,image/png,image/jpeg,image/webp');
    expect(pngToIco.seo.metaDescription).toContain('PNG, JPG or WebP');
    expect(copyOf(pngToIco)).toContain('reads PNG, JPG and WebP images');
    expect(copyOf(pngToIco)).not.toMatch(/\b(?:GIF|BMP|AVIF|TIFF|HEIC)\b/);
  });
});
