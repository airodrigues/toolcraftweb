import { describe, expect, it } from 'vitest';
import { LARGE_FILE_BYTES, checkFileSize, outputFilename, uniqueNames } from '../../../../src/engines/image/filename';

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

describe('uniqueNames', () => {
  it('numbers repeats from (2), before the extension', () => {
    expect(uniqueNames(['a.png', 'a.png', 'a.png'])).toEqual(['a.png', 'a (2).png', 'a (3).png']);
  });

  it('leaves distinct names alone and keeps the order', () => {
    expect(uniqueNames(['b.webp', 'a.webp'])).toEqual(['b.webp', 'a.webp']);
  });

  it('treats names that differ only in case as the same (Windows and macOS would)', () => {
    expect(uniqueNames(['Photo.png', 'photo.png'])).toEqual(['Photo.png', 'photo (2).png']);
  });

  it('skips a number that is already taken by another file', () => {
    expect(uniqueNames(['a.png', 'a (2).png', 'a.png'])).toEqual(['a.png', 'a (2).png', 'a (3).png']);
  });

  it('handles names without an extension and dotfiles', () => {
    expect(uniqueNames(['README', 'README'])).toEqual(['README', 'README (2)']);
    expect(uniqueNames(['.png', '.png'])).toEqual(['.png', '.png (2)']);
  });
});
