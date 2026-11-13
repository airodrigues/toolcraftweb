import { describe, expect, it } from 'vitest';
import {
  COMMON_RATIOS,
  describeRatio,
  describeSize,
  nearestCommonRatio,
  parseRatio,
  reduceRatio,
  solveDimensions,
} from '../../../../src/engines/css/aspect-ratio';

describe('reduceRatio', () => {
  it('divides by the greatest common divisor', () => {
    expect(reduceRatio(1920, 1080)).toEqual({ w: 16, h: 9 });
    expect(reduceRatio(1366, 768)).toEqual({ w: 683, h: 384 });
    expect(reduceRatio(1024, 768)).toEqual({ w: 4, h: 3 });
    expect(reduceRatio(7, 7)).toEqual({ w: 1, h: 1 });
    expect(reduceRatio(1080, 1920)).toEqual({ w: 9, h: 16 });
  });

  it('turns decimals into whole numbers first', () => {
    expect(reduceRatio(2.35, 1)).toEqual({ w: 47, h: 20 });
    expect(reduceRatio(1.85, 1)).toEqual({ w: 37, h: 20 });
  });

  it('throws a RangeError for sides that are not above 0', () => {
    expect(() => reduceRatio(0, 5)).toThrow(RangeError);
    expect(() => reduceRatio(5, -1)).toThrow(RangeError);
    expect(() => reduceRatio(Number.NaN, 5)).toThrow(RangeError);
    expect(() => reduceRatio(Number.POSITIVE_INFINITY, 5)).toThrow(RangeError);
  });
});

describe('solveDimensions', () => {
  it('solves the missing side, rounded to a whole pixel', () => {
    expect(solveDimensions({ w: 16, h: 9 }, { width: 1280 })).toEqual({ width: 1280, height: 720 });
    expect(solveDimensions({ w: 4, h: 3 }, { height: 600 })).toEqual({ width: 800, height: 600 });
    expect(solveDimensions({ w: 16, h: 9 }, { width: 1000 })).toEqual({ width: 1000, height: 563 });
  });

  it('throws a RangeError for a ratio or side that is not above 0', () => {
    expect(() => solveDimensions({ w: 0, h: 9 }, { width: 100 })).toThrow(RangeError);
    expect(() => solveDimensions({ w: 16, h: 9 }, { height: 0 })).toThrow(RangeError);
  });
});

describe('nearestCommonRatio', () => {
  it('names a common ratio within 1%', () => {
    expect(nearestCommonRatio(1366, 768)).toBe('16:9');
    expect(nearestCommonRatio(1920, 1080)).toBe('16:9');
    expect(nearestCommonRatio(854, 480)).toBe('16:9');
    expect(nearestCommonRatio(1280, 800)).toBe('16:10');
    expect(nearestCommonRatio(2520, 1080)).toBe('21:9');
    expect(nearestCommonRatio(1080, 1350)).toBe('4:5');
    expect(nearestCommonRatio(600, 800)).toBe('3:4');
  });

  it('returns null when no common ratio is within 1%', () => {
    expect(nearestCommonRatio(1000, 700)).toBeNull();
    expect(nearestCommonRatio(5, 1)).toBeNull();
    // "21:9" ultrawide monitors are really 64:27 (2.37:1) and 43:18 (2.39:1), over 1% from 21:9.
    expect(nearestCommonRatio(2560, 1080)).toBeNull();
    expect(nearestCommonRatio(3440, 1440)).toBeNull();
  });

  it('checks the list from the brief', () => {
    expect(COMMON_RATIOS).toEqual(['1:1', '4:3', '3:2', '16:10', '16:9', '21:9', '9:16', '4:5', '2:3', '3:4']);
  });
});

describe('parseRatio', () => {
  it('reads W:H, W/H and W x H', () => {
    expect(parseRatio('16:9')).toEqual({ w: 16, h: 9 });
    expect(parseRatio(' 4 / 3 ')).toEqual({ w: 4, h: 3 });
    expect(parseRatio('21x9')).toEqual({ w: 21, h: 9 });
    expect(parseRatio('2.35:1')).toEqual({ w: 2.35, h: 1 });
  });

  it('returns null for anything else', () => {
    for (const s of ['', '16', '16:0', '0:9', 'a:b', '16:9:1', '-16:9']) expect(parseRatio(s), s).toBeNull();
  });
});

describe('describeSize', () => {
  it('states the size and the simplest ratio', () => {
    expect(describeSize({ w: 16, h: 9 }, { width: 1280 })).toBe('1280 × 720 px · ratio 16:9');
    expect(describeSize({ w: 8, h: 6 }, { height: 600 })).toBe('800 × 600 px · ratio 4:3');
  });

  it('says when the solved side was rounded', () => {
    expect(describeSize({ w: 16, h: 9 }, { width: 1000 })).toBe(
      '1000 × 563 px · ratio 16:9 · height rounded from 562.5',
    );
    expect(describeSize({ w: 16, h: 9 }, { height: 100 })).toBe(
      '178 × 100 px · ratio 16:9 · width rounded from 177.7778',
    );
  });
});

describe('describeRatio', () => {
  it('gives the simplest ratio, the decimal and the nearest common ratio', () => {
    expect(describeRatio(1366, 768)).toBe('1366 × 768 = 683:384 (1.7786:1) ≈ 16:9');
    expect(describeRatio(1920, 1080)).toBe('1920 × 1080 = 16:9 (1.7778:1)');
    expect(describeRatio(1000, 700)).toBe('1000 × 700 = 10:7 (1.4286:1)');
  });
});
