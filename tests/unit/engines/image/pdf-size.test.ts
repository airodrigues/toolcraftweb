import { describe, expect, it } from 'vitest';
import { A4_PT, LETTER_PT, MAX_PDF_PAGE_PT, checkPdfPage, pageSizePt, placeOnPage } from '../../../../src/engines/image/pdf';

describe('pageSizePt', () => {
  it('fit: the SVG size in px × 0.75 (96 px = 72 pt)', () => {
    expect(pageSizePt('fit', 'portrait', { width: 240, height: 120 })).toEqual({ width: 180, height: 90 });
  });

  it('fit ignores orientation: the page always has the drawing’s shape', () => {
    expect(pageSizePt('fit', 'landscape', { width: 240, height: 120 })).toEqual({ width: 180, height: 90 });
    expect(pageSizePt('fit', 'landscape', { width: 120, height: 240 })).toEqual({ width: 90, height: 180 });
  });

  it('A4 and Letter in points; landscape swaps the sides', () => {
    const any = { width: 10, height: 10 };
    expect(pageSizePt('a4', 'portrait', any)).toEqual({ width: 595.28, height: 841.89 });
    expect(pageSizePt('a4', 'landscape', any)).toEqual({ width: 841.89, height: 595.28 });
    expect(pageSizePt('letter', 'portrait', any)).toEqual({ width: 612, height: 792 });
    expect(pageSizePt('letter', 'landscape', any)).toEqual({ width: 792, height: 612 });
    expect(A4_PT).toEqual({ width: 595.28, height: 841.89 });
    expect(LETTER_PT).toEqual({ width: 612, height: 792 });
  });
});

describe('placeOnPage', () => {
  it('fit with no margin fills the page exactly', () => {
    expect(placeOnPage({ width: 180, height: 90 }, { width: 240, height: 120 }, 0)).toEqual({
      x: 0,
      y: 0,
      width: 180,
      height: 90,
    });
  });

  it('a wide drawing on A4 portrait fills the width inside the margins and is centred vertically', () => {
    const box = placeOnPage({ width: 595.28, height: 841.89 }, { width: 240, height: 120 }, 36);
    expect(box.x).toBeCloseTo(36);
    expect(box.width).toBeCloseTo(523.28);
    expect(box.height).toBeCloseTo(261.64);
    expect(box.y).toBeCloseTo((841.89 - 261.64) / 2);
  });

  it('a tall drawing on Letter landscape fills the height and is centred horizontally', () => {
    const box = placeOnPage({ width: 792, height: 612 }, { width: 100, height: 400 }, 36);
    expect(box.height).toBeCloseTo(540);
    expect(box.width).toBeCloseTo(135);
    expect(box.y).toBeCloseTo(36);
    expect(box.x).toBeCloseTo((792 - 135) / 2);
  });

  it('a small drawing is scaled up to the page, keeping its ratio', () => {
    const box = placeOnPage({ width: 612, height: 792 }, { width: 24, height: 24 }, 36);
    expect(box.width).toBeCloseTo(540);
    expect(box.height).toBeCloseTo(540);
  });
});

describe('checkPdfPage', () => {
  it('accepts pages up to the 14,400 pt PDF limit and refuses larger ones', () => {
    expect(MAX_PDF_PAGE_PT).toBe(14400);
    expect(checkPdfPage({ width: 14400, height: 100 })).toBeNull();
    expect(checkPdfPage({ width: 14400.5, height: 100 })).toMatch(/14,400 pt/);
  });
});
