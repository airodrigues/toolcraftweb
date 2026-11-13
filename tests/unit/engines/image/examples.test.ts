// @vitest-environment jsdom
/**
 * The SVG to PNG page shows an example, a size table and numeric limits. They
 * must be what the engine produces, so a behaviour change cannot leave stale
 * copy. (Text: ../text/examples.test.ts; data: ../data/examples.test.ts; CSS: ../css/examples.test.ts.)
 */
import { describe, expect, it } from 'vitest';
import tool from '../../../../src/data/tools/svg-to-png';
import { LARGE_FILE_BYTES } from '../../../../src/engines/image/filename';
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
