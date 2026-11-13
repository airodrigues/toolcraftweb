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
import pngToWebp from '../../../../src/data/tools/png-to-webp';
import tool from '../../../../src/data/tools/svg-to-png';
import svgToIco from '../../../../src/data/tools/svg-to-ico';
import svgToPdf from '../../../../src/data/tools/svg-to-pdf';
import webpToPng from '../../../../src/data/tools/webp-to-png';
import { formatBytes, sizeChange } from '../../../../src/engines/image/bytes';
import { LARGE_FILE_BYTES, ZIP_NAME, outputFilename, uniqueNames } from '../../../../src/engines/image/filename';
import {
  A4_PT,
  LETTER_PT,
  MAX_PDF_PAGE_PT,
  PAGE_MARGIN_PT,
  PT_PER_PX,
  pageSizePt,
  placeOnPage,
} from '../../../../src/engines/image/pdf';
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

describe('png-to-webp and webp-to-png pages', () => {
  const copyOf = (t: typeof pngToWebp) =>
    [t.seo.metaDescription, t.seo.tagline, t.content.details, ...t.content.howTo, ...t.content.faqs.map((f) => f.a)].join(
      '\n',
    );
  const widget = readFileSync(
    resolve(dirname(fileURLToPath(import.meta.url)), '../../../../src/widgets/RasterConvert.astro'),
    'utf8',
  );
  const client = readFileSync(
    resolve(dirname(fileURLToPath(import.meta.url)), '../../../../src/widgets/raster-convert.client.ts'),
    'utf8',
  );

  it('png-to-webp example: the names in the zip are what the engine gives', () => {
    const { example } = pngToWebp.content;
    expect(example?.outputLabel).toBe(`In ${ZIP_NAME}`);
    const inputs = example!.input.split('\n');
    expect(example?.output).toBe(uniqueNames(inputs.map((n) => outputFilename(n, 'webp'))).join('\n'));
  });

  it('webp-to-png example: the row is what the engine formats', () => {
    const { example } = webpToPng.content;
    const [before, after] = [48 * 1024, 120 * 1024];
    expect(example?.inputLabel).toBe('A 48 KB WebP');
    expect(example?.outputLabel).toBe('Its row after converting to a 120 KB PNG');
    expect(example?.output).toBe(
      `${example!.input} → ${outputFilename(example!.input, 'png')}\n${formatBytes(before)} → ${formatBytes(after)} (${sizeChange(before, after)})`,
    );
  });

  it('the duplicate names in the copy match uniqueNames', () => {
    expect(copyOf(pngToWebp)).toContain(uniqueNames(['photo.webp', 'photo.webp']).join(' and '));
    expect(copyOf(webpToPng)).toContain(uniqueNames(['banner.png', 'banner.png']).join(' and '));
  });

  it('the default quality in the copy is the slider default (0.8 → 80)', () => {
    expect(widget).toContain('const DEFAULT_QUALITY = 80;');
    expect(copyOf(pngToWebp)).toContain('It starts at 80');
  });

  it('the progress text in the copy is the one the widget shows', () => {
    expect(client).toContain('`Converting ${i + 1} of ${total}…`');
    for (const t of [pngToWebp, webpToPng]) expect(copyOf(t)).toContain('"Converting 2 of 5…"');
  });

  it('the limits match the engine', () => {
    for (const t of [pngToWebp, webpToPng]) {
      expect(copyOf(t)).toContain(`${fmt(MAX_OUTPUT_SIDE)} px on a side`);
      expect(copyOf(t)).toContain(`${Math.round(MAX_OUTPUT_PIXELS / 1e6)} megapixels`);
      expect(copyOf(t)).toContain(`${LARGE_FILE_BYTES / 1024 / 1024} MB`);
    }
  });

  it('each page names the formats its dropzone accepts, and only those', () => {
    const accepts = [...widget.matchAll(/accept="([^"]*)"/g)].map((m) => m[1]);
    expect(accepts).toEqual(['.png,.jpg,.jpeg,image/png,image/jpeg', '.webp,image/webp']);
    expect(pngToWebp.seo.metaDescription).toContain('PNG and JPG images');
    expect(copyOf(pngToWebp)).toContain('reads PNG and JPG images');
    expect(webpToPng.content.howTo[0]).toContain('.webp files');
    for (const t of [pngToWebp, webpToPng]) expect(copyOf(t)).not.toMatch(/\b(?:GIF|BMP|AVIF|TIFF|HEIC)\b/);
  });
});

describe('svg-to-pdf page', () => {
  const pt = (n: number) => String(Math.round(n * 100) / 100);
  const copy = [
    svgToPdf.seo.metaDescription,
    svgToPdf.content.details,
    ...svgToPdf.content.howTo,
    ...svgToPdf.content.faqs.map((f) => f.a),
  ].join('\n');

  it('example: the viewBox SVG with Fit to drawing gives the stated page', () => {
    const { example } = svgToPdf.content;
    const page = pageSizePt('fit', 'portrait', sizeOf(example!.input.replace('…', '')));
    expect(example?.output).toBe(`${pt(page.width)} × ${pt(page.height)} pt`);
  });

  it('page table: each row is what pageSizePt and placeOnPage give for a 240 × 120 px SVG', () => {
    const svg = { width: 240, height: 120 };
    const choices = {
      'Fit to drawing': ['fit', 'portrait', 0],
      'A4 portrait': ['a4', 'portrait', PAGE_MARGIN_PT],
      'A4 landscape': ['a4', 'landscape', PAGE_MARGIN_PT],
      'Letter portrait': ['letter', 'portrait', PAGE_MARGIN_PT],
      'Letter landscape': ['letter', 'landscape', PAGE_MARGIN_PT],
    } as const;
    const rows = svgToPdf.content.table!.rows;
    expect(rows.map((r) => r[0])).toEqual(Object.keys(choices));
    for (const [label, pageSize, drawing] of rows) {
      const [page, orientation, margin] = choices[label as keyof typeof choices];
      const size = pageSizePt(page, orientation, svg);
      const box = placeOnPage(size, svg, margin);
      expect(pageSize, label).toBe(`${pt(size.width)} × ${pt(size.height)}`);
      expect(drawing, label).toBe(`${pt(box.width)} × ${pt(box.height)}`);
    }
  });

  it('the page sizes, margin and limits in the copy match the engine', () => {
    expect(copy).toContain(`A4 (${A4_PT.width} × ${A4_PT.height} pt)`);
    expect(copy).toContain(`Letter (${LETTER_PT.width} × ${LETTER_PT.height} pt)`);
    expect(copy).toContain(`${PAGE_MARGIN_PT} pt (half-inch) margin`);
    expect(copy).toContain(`1 px becomes ${PT_PER_PX} pt`);
    expect(copy).toContain(`${fmt(MAX_PDF_PAGE_PT)} pt (200 inches)`);
    expect(copy).toContain(`${fmt(MAX_PDF_PAGE_PT / PT_PER_PX)} px`);
    expect(copy).toContain(`${FALLBACK_SIZE} × ${FALLBACK_SIZE} px`);
    expect(copy).toContain(`${LARGE_FILE_BYTES / 1024 / 1024} MB`);
  });

  it('the unsupported features in the copy are the ones the notice names', async () => {
    const { unsupportedFeatures } = await import('../../../../src/engines/image/svg-sanitize');
    const root = new DOMParser().parseFromString(
      '<svg xmlns="http://www.w3.org/2000/svg"><filter/><mask/><foreignObject/><textPath/></svg>',
      'image/svg+xml',
    ).documentElement;
    const named = unsupportedFeatures(root);
    expect(named).toEqual(['filters', 'masks', 'HTML in <foreignObject>', 'text on a path']);
    expect(svgToPdf.content.details).toContain('masks, HTML inside `<foreignObject>` and text on a path');
  });
});
