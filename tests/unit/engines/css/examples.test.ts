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
import videoTool from '../../../../src/data/tools/video-bitrate-calculator';
import boxShadowTool from '../../../../src/data/tools/box-shadow-generator';
import {
  LIMITS,
  MAX_LAYERS,
  PRESETS,
  layerToCss,
  toCssDeclaration,
  toCssValue,
} from '../../../../src/engines/css/box-shadow';
import { clusters } from '../../../../src/data/clusters';
import {
  CODECS,
  RESOLUTIONS,
  bitrateForSize,
  describeBitrateForSize,
  describeRecommendation,
  fileSizeMB,
  formatRange,
  parseDuration,
  recommendBitrate,
} from '../../../../src/engines/css/video-bitrate';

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

describe('video bitrate page', () => {
  it('example is the size → bitrate status line', () => {
    const ex = videoTool.content.example!;
    expect(ex.input).toBe('500 MB · 00:10:00 · 128 kbps audio');
    expect(ex.output).toBe(describeBitrateForSize(500, 600, 128));
  });

  it('table is the whole recommendation table, per codec, from the engine', () => {
    const t = videoTool.content.table!;
    expect(t.headers).toEqual(['Resolution', 'Frame rate', 'H.264', 'H.265 (HEVC)', 'AV1']);
    const expected = RESOLUTIONS.flatMap((resolution) =>
      ([
        ['24–30 fps', 30],
        ['48–60 fps', 60],
      ] as const).map(([label, fps]) => [
        resolution,
        label,
        ...CODECS.map((codec) => formatRange(recommendBitrate({ resolution, fps, codec }))),
      ]),
    );
    expect(t.rows).toEqual(expected);
  });

  it('figures quoted in the copy hold', () => {
    const copy = JSON.stringify(videoTool.content);
    // 1080p at 30 and 60 fps (FAQ), and the per-minute line the widget shows.
    expect(formatRange(recommendBitrate({ resolution: '1080p', fps: 30, codec: 'h264' }))).toBe('8–10 Mbps');
    expect(formatRange(recommendBitrate({ resolution: '1080p', fps: 60, codec: 'h264' }))).toBe('12–15 Mbps');
    expect(formatRange(recommendBitrate({ resolution: '2160p', fps: 30, codec: 'h264' }))).toBe('35–45 Mbps');
    expect(describeRecommendation({ minKbps: 8000, maxKbps: 10000 })).toContain('about 61–76 MB per minute');
    for (const s of ['8–10 Mbps', '12–15 Mbps', '35–45 Mbps', '60.96 MB', '58.14 MB', '6538 kbps', '4557.60 MB']) {
      expect(copy, s).toContain(s);
    }
    // The file-size formula example and the Windows (binary MB) figure.
    expect(fileSizeMB(8000, 60, 128)).toBe(60.96);
    expect(((60.96 * 1e6) / 2 ** 20).toFixed(2)).toBe('58.14');
    expect(bitrateForSize(500, 600, 128)).toBe(6538);
    // Duration rule in the details: only the first part may reach 60.
    expect(videoTool.content.details).toContain('75:00 is 75 minutes');
    expect(parseDuration('75:00')).toEqual({ ok: true, value: 4500 });
    expect(parseDuration('01:75:00').ok).toBe(false);
    // The widget converts bitrate ↔ size only; it never solves for the duration.
    expect(copy).not.toMatch(/between bitrate, duration and file size/);
    expect(videoTool.seo.metaDescription).not.toMatch(/duration and file size/);
    // Nor does the hub page that lists it.
    const hub = JSON.stringify(clusters);
    expect(hub).not.toMatch(/bitrate, duration and file size/);
    expect(hub).toContain('turns a bitrate into a file size, or a size limit into a bitrate');
    expect(fileSizeMB(10000, 3600, 128).toFixed(2)).toBe('4557.60');
    // "roughly 1.5 times as much" for 48–60 fps
    for (const resolution of RESOLUTIONS) {
      const std = recommendBitrate({ resolution, fps: 30, codec: 'h264' });
      const high = recommendBitrate({ resolution, fps: 60, codec: 'h264' });
      expect(high.minKbps / std.minKbps, resolution).toBeCloseTo(1.5, 1);
      expect(high.maxKbps / std.maxKbps, resolution).toBeCloseTo(1.5, 1);
    }
  });
});

describe('box-shadow page', () => {
  it('example is the Layered preset’s declaration', () => {
    const ex = boxShadowTool.content.example!;
    const layered = PRESETS.find((p) => p.name === 'Layered')!;
    expect(ex.input).toBe(`Layered (${layered.layers.length} layers)`);
    expect(ex.output).toBe(toCssDeclaration(layered.layers));
  });

  it('table lists every preset with its value from the engine', () => {
    const t = boxShadowTool.content.table!;
    expect(t.rows).toEqual(PRESETS.map((p) => [p.name, toCssValue(p.layers)]));
  });

  it('figures quoted in the copy hold', () => {
    const copy = JSON.stringify(boxShadowTool);
    expect(MAX_LAYERS).toBe(10);
    expect(copy).toContain('up to 10 layers');
    expect(copy).toContain('as many as ten layers');
    expect(PRESETS).toHaveLength(6);
    expect(copy).toContain('six presets');
    expect(LIMITS.x).toEqual({ min: -100, max: 100 });
    expect(LIMITS.spread).toEqual({ min: -100, max: 100 });
    expect(LIMITS.blur).toEqual({ min: 0, max: 200 });
    expect(boxShadowTool.content.details).toContain('from −100 to 100 px and the blur from 0 to 200 px');
    expect(layerToCss({ x: 4, y: 4, blur: 0, spread: 0, color: '#E4572E', opacity: 1, inset: false })).toBe(
      '4px 4px 0px 0px rgba(228, 87, 46, 1)',
    );
    expect(boxShadowTool.content.details).toContain('`#E4572E` at 100% becomes `rgba(228, 87, 46, 1)`');
    expect(toCssDeclaration([])).toBe('box-shadow: none;');
    expect(toCssValue(PRESETS.find((p) => p.name === 'Soft')!.layers)).toBe('0px 8px 24px -4px rgba(0, 0, 0, 0.12)');
    expect(copy).toContain('0px 8px 24px -4px rgba(0, 0, 0, 0.12)');
    expect(PRESETS.find((p) => p.name === 'Layered')!.layers).toHaveLength(5);
    expect(copy).toContain('stacks five faint shadows');
    // drop-shadow() follows the drawn shape; transparent areas cast no shadow.
    expect(copy).not.toContain('including the transparent areas');
    expect(copy).toContain('transparent areas cast none');
  });
});
