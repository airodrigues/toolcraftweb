/**
 * File naming and size checks shared by the image converters. Pure: no DOM.
 */

/** Files above this size get a warning (spec §7: files over 50 MB trigger a warning). */
export const LARGE_FILE_BYTES = 50 * 1024 * 1024;

/**
 * The download name for a converted file: the input name with its last
 * extension swapped (`logo.svg` → `logo.png`). No name gives `image.<ext>`.
 */
export function outputFilename(inputName: string | undefined, ext: string): string {
  const extension = ext.replace(/^\./, '');
  const name = (inputName ?? '').trim();
  if (name === '') return `image.${extension}`;
  const dot = name.lastIndexOf('.');
  const base = dot > 0 ? name.slice(0, dot) : name;
  return `${base}.${extension}`;
}

/** The warning for a file over 50 MB, or null. Accepts a File or anything with a size. */
export function checkFileSize(file: Pick<File, 'size'>): string | null {
  if (file.size <= LARGE_FILE_BYTES) return null;
  const mb = Math.round(file.size / 1024 / 1024);
  return `This file is ${mb} MB. Files over 50 MB can take a long time to convert, and the browser may run out of memory.`;
}
