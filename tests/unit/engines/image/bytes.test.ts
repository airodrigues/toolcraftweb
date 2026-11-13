import { describe, expect, it } from 'vitest';
import { formatBytes, sizeChange } from '../../../../src/engines/image/bytes';

describe('formatBytes', () => {
  it('uses B below 1 KB, then KB and MB with one decimal', () => {
    expect(formatBytes(0)).toBe('0 B');
    expect(formatBytes(1023)).toBe('1,023 B');
    expect(formatBytes(1536)).toBe('1.5 KB');
    expect(formatBytes(5 * 1024 * 1024 + 300 * 1024)).toBe('5.3 MB');
  });
});

describe('sizeChange', () => {
  it('gives a smaller file as a negative whole percentage with a minus sign', () => {
    expect(sizeChange(1000, 400)).toBe('−60%');
  });

  it('gives a larger file with a plus sign', () => {
    expect(sizeChange(1000, 1200)).toBe('+20%');
  });

  it('gives 0% for no change, and never "−0%" or "+0%"', () => {
    expect(sizeChange(1000, 1000)).toBe('0%');
    expect(sizeChange(1000, 999)).toBe('0%');
    expect(sizeChange(1000, 1004)).toBe('0%');
  });

  it('is empty when there is no original size to compare with', () => {
    expect(sizeChange(0, 10)).toBe('');
  });
});
