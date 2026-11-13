import { describe, expect, it } from 'vitest';
import { LARGE_FILE_BYTES, checkFileSize, outputFilename } from '../../../../src/engines/image/filename';

describe('outputFilename', () => {
  it('swaps the extension', () => {
    expect(outputFilename('logo.svg', 'png')).toBe('logo.png');
    expect(outputFilename('Logo.SVG', 'ico')).toBe('Logo.ico');
  });

  it('only replaces the last extension', () => {
    expect(outputFilename('my file.final.svg', 'png')).toBe('my file.final.png');
  });

  it('names an unnamed input "image"', () => {
    expect(outputFilename(undefined, 'png')).toBe('image.png');
    expect(outputFilename('', 'png')).toBe('image.png');
    expect(outputFilename('   ', 'png')).toBe('image.png');
  });

  it('keeps a name without an extension, and a leading dot as part of the name', () => {
    expect(outputFilename('logo', 'png')).toBe('logo.png');
    expect(outputFilename('.hidden', 'png')).toBe('.hidden.png');
  });

  it('accepts the extension with or without a dot', () => {
    expect(outputFilename('logo.svg', '.pdf')).toBe('logo.pdf');
  });
});

describe('checkFileSize', () => {
  it('says nothing up to 50 MB', () => {
    expect(LARGE_FILE_BYTES).toBe(50 * 1024 * 1024);
    expect(checkFileSize({ size: 0 })).toBeNull();
    expect(checkFileSize({ size: LARGE_FILE_BYTES })).toBeNull();
  });

  it('warns above 50 MB, naming the size', () => {
    const warning = checkFileSize({ size: 63 * 1024 * 1024 });
    expect(warning).toMatch(/63 MB/);
    expect(warning).toMatch(/50 MB/);
  });
});
