/**
 * Each CSS calculator page shows an Example and a table. They must be what
 * the engines produce, so a behaviour change cannot leave stale copy.
 * (Text tools: ../text/examples.test.ts; data tools: ../data/examples.test.ts.)
 */
import { describe, expect, it } from 'vitest';
import {
  describeRatio,
  describeSize,
  nearestCommonRatio,
  reduceRatio,
} from '../../../../src/engines/css/aspect-ratio';
import { convertBatch, formatBatch, formatNumber, parseNumber, pxToRem, remToPx } from '../../../../src/engines/css/px-rem';
import pxToRemTool from '../../../../src/data/tools/px-to-rem-converter';
import remToPxTool from '../../../../src/data/tools/rem-to-px-converter';
import aspectTool from '../../../../src/data/tools/aspect-ratio-calculator';
import aspect169Tool from '../../../../src/data/tools/aspect-ratio-calculator-16-9';
import aspect43Tool from '../../../../src/data/tools/aspect-ratio-calculator-4-3';

/** "1920 × 1080" → [1920, 1080] */
function size(cell: string): [number, number] {
  const m = /^(\d+) × (\d+)$/.exec(cell);
  if (!m) throw new Error(`not a size: ${cell}`);
  return [Number(m[1]), Number(m[2])];
}

describe('px/rem pages', () => {
  it('px-to-rem example is the batch output at 16px', () => {
    const ex = pxToRemTool.content.example!;
    expect(formatBatch(convertBatch(ex.input, 'px-to-rem', 16))).toBe(ex.output);
  });

  it('rem-to-px example is the batch output at 16px', () => {
    const ex = remToPxTool.content.example!;
    expect(formatBatch(convertBatch(ex.input, 'rem-to-px', 16))).toBe(ex.output);
  });

  it('px-to-rem table is px 1–64 at a 16px root', () => {
    const t = pxToRemTool.content.table!;
    expect(t.headers).toEqual(['px', 'rem']);
    expect(t.rows).toEqual(
      Array.from({ length: 64 }, (_, i) => [`${i + 1}px`, `${formatNumber(pxToRem(i + 1, 16))}rem`]),
    );
  });

  it('a comma is a decimal point, as both pages say: 1,000 is 1', () => {
    expect(parseNumber('1,000')).toBe(1);
    expect(pxToRemTool.content.details).toContain('not `1,000`');
    expect(remToPxTool.content.details).toContain('`1,000` means 1');
  });

  it('rem-to-px table runs 0.125–4rem at 16, 10 and 20px roots', () => {
    const t = remToPxTool.content.table!;
    expect(t.headers).toEqual(['rem', '16px root', '10px root', '20px root']);
    const rems = t.rows.map((r) => Number(r[0]!.replace('rem', '')));
    expect(rems[0]).toBe(0.125);
    expect(rems.at(-1)).toBe(4);
    for (const row of t.rows) {
      const rem = Number(row[0]!.replace('rem', ''));
      expect(row).toEqual([
        `${formatNumber(rem)}rem`,
        ...[16, 10, 20].map((base) => `${formatNumber(remToPx(rem, base))}px`),
      ]);
    }
  });
});

describe('aspect-ratio pages', () => {
  it('generic example is the "find the ratio" output', () => {
    const ex = aspectTool.content.example!;
    expect(describeRatio(...size(ex.input))).toBe(ex.output);
  });

  it('16:9 example: a width at 16:9', () => {
    const ex = aspect169Tool.content.example!;
    expect(describeSize({ w: 16, h: 9 }, { width: Number(ex.input) })).toBe(ex.output);
  });

  it('4:3 example: a height at 4:3', () => {
    const ex = aspect43Tool.content.example!;
    expect(describeSize({ w: 4, h: 3 }, { height: Number(ex.input) })).toBe(ex.output);
  });

  it('common-ratios table: decimals and example sizes match each ratio', () => {
    const t = aspectTool.content.table!;
    expect(t.rows.map((r) => r[0])).toEqual([
      '1:1', '4:3', '3:2', '16:10', '16:9', '21:9', '9:16', '4:5', '2:3', '3:4',
    ]);
    for (const [ratio, decimal, example] of t.rows) {
      const [w, h] = ratio!.split(':').map(Number) as [number, number];
      expect(decimal, ratio).toBe(formatNumber(w / h));
      // Compare simplest forms: 16:10 is written as 8:5 once reduced.
      expect(reduceRatio(...size(example!)), ratio).toEqual(reduceRatio(w, h));
      expect(nearestCommonRatio(...size(example!)), ratio).toBe(ratio);
    }
  });

  it('16:9 table: the brief’s resolutions, each reduced by the engine', () => {
    const t = aspect169Tool.content.table!;
    expect(t.rows.map((r) => r[1])).toEqual([
      '640 × 360', '854 × 480', '1280 × 720', '1920 × 1080', '2560 × 1440', '3840 × 2160', '7680 × 4320',
    ]);
    for (const row of t.rows) {
      const [w, h] = size(row[1]!);
      const r = reduceRatio(w, h);
      expect(row[2], row[1]).toBe(`${r.w}:${r.h}`);
      expect(nearestCommonRatio(w, h), row[1]).toBe('16:9');
    }
  });

  it('4:3 table: the brief’s resolutions, all exactly 4:3, with megapixels', () => {
    const t = aspect43Tool.content.table!;
    expect(t.rows.map((r) => r[1])).toEqual([
      '640 × 480', '800 × 600', '1024 × 768', '1280 × 960', '1400 × 1050', '1600 × 1200', '2048 × 1536',
    ]);
    for (const row of t.rows) {
      const [w, h] = size(row[1]!);
      expect(reduceRatio(w, h), row[1]).toEqual({ w: 4, h: 3 });
      expect(row[2], row[1]).toBe(((w * h) / 1e6).toFixed(2));
    }
  });

  it('claims in the copy hold', () => {
    // 21:9 ultrawides are not within 1% of 21:9; 1366 × 768 and 2732 × 2048 are near 16:9 and 4:3.
    expect(describeRatio(2560, 1080)).toBe('2560 × 1080 = 64:27 (2.3704:1)');
    expect(describeRatio(3440, 1440)).toBe('3440 × 1440 = 43:18 (2.3889:1)');
    expect(describeRatio(2732, 2048)).toBe('2732 × 2048 = 683:512 (1.334:1) ≈ 4:3');
    // Retro scaling (4:3 page) and the 1000-wide rounding (generic page).
    expect(describeSize({ w: 4, h: 3 }, { height: 896 })).toBe(
      '1195 × 896 px · ratio 4:3 · width rounded from 1194.6667',
    );
    expect(describeSize({ w: 16, h: 9 }, { width: 1000 })).toContain('height rounded from 562.5');
    expect(describeSize({ w: 4, h: 3 }, { height: 1080 })).toBe('1440 × 1080 px · ratio 4:3');
  });
});
