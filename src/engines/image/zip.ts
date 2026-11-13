/**
 * "Download all": pack converted images into one .zip with fflate. Pure (no
 * DOM), but fflate is a library: widgets load this module with a dynamic
 * import() only when the user asks for the zip.
 */
import { zipSync, type Zippable } from 'fflate';
import { uniqueNames } from './filename';

// The zip's name lives in ./filename so widgets can use it without importing fflate.
export { ZIP_NAME } from './filename';

/**
 * A zip holding `files` in order. Entries are stored, not deflated
 * (`level: 0`): PNG and WebP are already compressed, so deflating would cost
 * time for almost nothing. Repeated names get ` (2)`, ` (3)`… (uniqueNames).
 */
export function zipFiles(files: { name: string; data: Uint8Array }[]): Uint8Array {
  if (files.length === 0) throw new RangeError('There are no files to zip.');
  const names = uniqueNames(files.map((f) => f.name));
  const entries: Zippable = {};
  files.forEach((file, i) => {
    entries[names[i]!] = file.data;
  });
  return zipSync(entries, { level: 0 });
}
